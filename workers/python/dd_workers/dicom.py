"""DICOM de-identification — PS3.15 Annex E Basic Application Level Confidentiality Profile
(subset covering the attributes that appear in dental CBCT / intraoral / panoramic exports).

Actions: X remove, Z replace with empty (type 2), D replace with dummy, U remap UID.
UIDs are remapped with a per-job random salt -> new ``2.25.<int>`` UIDs, consistent across
all files of the job (so Study/Series/Frame-of-Reference relationships survive) but not
reversible or linkable across jobs. Private tags, overlays and curves are removed. Pixel
data is NOT inspected: burned-in text is flagged for manual review in the report.

Input: single .dcm or a ZIP of files. Non-DICOM entries in a ZIP are dropped (they may carry
PHI too) and listed in the report; a request with no DICOM at all is rejected.
Output: ZIP with files renamed ``DICOM/IM00001.dcm`` (original names can contain PHI).
"""
from __future__ import annotations

import hashlib
import io
import os
import zipfile
from collections import Counter
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

from .errors import WorkerError, bad_request, not_dicom
from .safezip import is_zip, iter_zip

# keyword -> action (PS3.15 Table E.1-1, Basic Profile column; dental-relevant subset)
BASIC_PROFILE: Dict[str, str] = {
    # patient
    "PatientName": "D",
    "PatientID": "D",
    "PatientBirthDate": "Z",
    "PatientBirthTime": "X",
    "PatientSex": "Z",
    "PatientAge": "X",
    "PatientSize": "X",
    "PatientWeight": "X",
    "PatientAddress": "X",
    "PatientTelephoneNumbers": "X",
    "PatientMotherBirthName": "X",
    "OtherPatientIDs": "X",
    "OtherPatientIDsSequence": "X",
    "OtherPatientNames": "X",
    "PatientBirthName": "X",
    "PatientComments": "X",
    "PatientInsurancePlanCodeSequence": "X",
    "MilitaryRank": "X",
    "BranchOfService": "X",
    "MedicalRecordLocator": "X",
    "EthnicGroup": "X",
    "Occupation": "X",
    "AdditionalPatientHistory": "X",
    "PregnancyStatus": "X",
    "ResponsiblePerson": "X",
    "ResponsibleOrganization": "X",
    "PatientState": "X",
    "IssuerOfPatientID": "X",
    "CountryOfResidence": "X",
    "RegionOfResidence": "X",
    # study / visit
    "AccessionNumber": "Z",
    "StudyID": "Z",
    "StudyDate": "Z",
    "SeriesDate": "X",
    "AcquisitionDate": "X",
    "ContentDate": "Z",
    "StudyTime": "Z",
    "SeriesTime": "X",
    "AcquisitionTime": "X",
    "ContentTime": "Z",
    "AcquisitionDateTime": "X",
    "InstanceCreationDate": "X",
    "InstanceCreationTime": "X",
    "StudyDescription": "X",
    "SeriesDescription": "X",
    "AdmittingDiagnosesDescription": "X",
    "ReasonForStudy": "X",
    "RequestedProcedureDescription": "X",
    "PerformedProcedureStepDescription": "X",
    "PerformedProcedureStepID": "X",
    "PerformedProcedureStepStartDate": "X",
    "PerformedProcedureStepStartTime": "X",
    "RequestAttributesSequence": "X",
    "ImageComments": "X",
    "AdmissionID": "X",
    "CurrentPatientLocation": "X",
    "PatientInstitutionResidence": "X",
    "VisitComments": "X",
    # people & places
    "ReferringPhysicianName": "Z",
    "ReferringPhysicianAddress": "X",
    "ReferringPhysicianTelephoneNumbers": "X",
    "PerformingPhysicianName": "X",
    "NameOfPhysiciansReadingStudy": "X",
    "PhysiciansOfRecord": "X",
    "RequestingPhysician": "X",
    "OperatorsName": "X",
    "InstitutionName": "X",
    "InstitutionAddress": "X",
    "InstitutionalDepartmentName": "X",
    "StationName": "X",
    "DeviceSerialNumber": "X",
    "PlateID": "X",
    "DetectorID": "X",
    "GantryID": "X",
    "ProtocolName": "X",
    "PersonName": "X",
    "ContentCreatorName": "X",
    "ScheduledPerformingPhysicianName": "X",
    "ReviewerName": "X",
    "VerifyingObserverName": "X",
    "DerivationDescription": "X",
    "FrameComments": "X",
    "TextComments": "X",
    "TextString": "X",
    # UIDs (remapped, consistent within the job)
    "StudyInstanceUID": "U",
    "SeriesInstanceUID": "U",
    "SOPInstanceUID": "U",
    "MediaStorageSOPInstanceUID": "U",
    "FrameOfReferenceUID": "U",
    "ReferencedSOPInstanceUID": "U",
    "ReferencedFrameOfReferenceUID": "U",
    "SynchronizationFrameOfReferenceUID": "U",
    "StorageMediaFileSetUID": "U",
    "ConcatenationUID": "U",
    "DimensionOrganizationUID": "U",
    "IrradiationEventUID": "U",
    "DeviceUID": "U",
    "InstanceCreatorUID": "U",
    "UID": "U",
}

DEID_METHOD = "DentaCarve PS3.15 E.1-1 basic; UIDs remapped; private removed"


@dataclass
class DeidResult:
    data: bytes
    files: int
    report: Dict[str, Any] = field(default_factory=dict)


class _UidMapper:
    def __init__(self, salt: bytes) -> None:
        self.salt = salt
        self.map: Dict[str, str] = {}

    def __call__(self, uid: str) -> str:
        uid = str(uid)
        if uid not in self.map:
            h = hashlib.sha256(self.salt + uid.encode()).digest()[:16]
            self.map[uid] = "2.25." + str(int.from_bytes(h, "big"))
        return self.map[uid]


def _dummy(vr: str, case_ref: str) -> Any:
    if vr == "PN":
        return case_ref or "ANONYMIZED"
    if vr in ("LO", "SH", "LT", "ST", "UT", "CS"):
        return (case_ref or "ANONYMIZED")[:16 if vr in ("SH", "CS") else 64]
    if vr == "DA":
        return "19000101"
    if vr == "TM":
        return "000000"
    if vr == "DT":
        return "19000101000000"
    return ""


def _deidentify_dataset(ds: Any, case_ref: str, uids: _UidMapper, changed: Counter) -> None:
    from pydicom.tag import Tag

    ds.remove_private_tags()
    # overlays (60xx), curves (50xx) — can carry annotations with names
    for elem in list(ds):
        g = elem.tag.group
        if (0x5000 <= g <= 0x50FF) or (0x6000 <= g <= 0x60FF and elem.tag.element in (0x3000, 0x4000, 0x0022)):
            del ds[elem.tag]
            changed["Overlay/Curve"] += 1

    def visit(dataset: Any) -> None:
        for elem in list(dataset):
            kw = elem.keyword
            if elem.VR == "SQ" and kw not in BASIC_PROFILE:
                for item in elem.value:
                    visit(item)
                continue
            action = BASIC_PROFILE.get(kw)
            if action is None:
                continue
            tag = Tag(elem.tag)
            if action == "X":
                del dataset[tag]
            elif action == "Z":
                elem.value = "" if elem.VR != "SQ" else []
            elif action == "D":
                elem.value = _dummy(elem.VR, case_ref)
            elif action == "U":
                if elem.VM > 1:
                    elem.value = [uids(v) for v in elem.value]
                elif elem.value:
                    elem.value = uids(elem.value)
            changed[kw] += 1

    visit(ds)
    if getattr(ds, "file_meta", None) is not None and "MediaStorageSOPInstanceUID" in ds.file_meta:
        ds.file_meta.MediaStorageSOPInstanceUID = uids(ds.file_meta.MediaStorageSOPInstanceUID)
        changed["MediaStorageSOPInstanceUID"] += 1
    ds.PatientIdentityRemoved = "YES"
    ds.DeidentificationMethod = DEID_METHOD
    from pydicom.dataset import Dataset
    from pydicom.sequence import Sequence

    code = Dataset()
    code.CodeValue = "113100"
    code.CodingSchemeDesignator = "DCM"
    code.CodeMeaning = "Basic Application Confidentiality Profile"
    ds.DeidentificationMethodCodeSequence = Sequence([code])


def _burn_in_risk(ds: Any) -> Optional[str]:
    if str(getattr(ds, "BurnedInAnnotation", "")).upper() == "YES":
        return "BurnedInAnnotation=YES"
    modality = str(getattr(ds, "Modality", "")).upper()
    if modality in ("US", "SC", "OT", "XC", "DOC"):
        return f"modality {modality} often has burned-in text"
    sop = str(getattr(ds, "SOPClassUID", ""))
    if sop.startswith("1.2.840.10008.5.1.4.1.1.7"):  # Secondary Capture family
        return "secondary capture image"
    return None


def _read(buf: bytes) -> Any:
    import pydicom
    from pydicom.errors import InvalidDicomError

    try:
        return pydicom.dcmread(io.BytesIO(buf), force=False)
    except (InvalidDicomError, Exception):
        return None


def deidentify_dicom(data: bytes, filename: str = "", case_ref: str = "", remove_tags: str = "default") -> DeidResult:
    if remove_tags not in ("default", "basic"):
        raise bad_request("options.removeTags must be 'default'")
    if not data:
        raise not_dicom("empty input")
    entries: List[Tuple[str, bytes]]
    if is_zip(data) or filename.lower().endswith(".zip"):
        entries = list(iter_zip(data))
    else:
        entries = [(filename or "file.dcm", data)]

    uids = _UidMapper(os.urandom(16))
    changed: Counter = Counter()
    skipped: List[str] = []
    warnings: List[str] = []
    out = io.BytesIO()
    n = 0
    with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name, buf in entries:
            ds = _read(buf)
            if ds is None:
                skipped.append(_safe_label(name))
                continue
            risk = _burn_in_risk(ds)
            _deidentify_dataset(ds, case_ref, uids, changed)
            n += 1
            if risk:
                warnings.append(f"IM{n:05d}: {risk}; pixel data may contain burned-in identifiers — review manually")
            buf_out = io.BytesIO()
            try:
                ds.save_as(buf_out, write_like_original=False)
            except Exception as e:  # pragma: no cover - malformed but parseable files
                raise WorkerError("DICOM_WRITE_FAILED", f"could not write de-identified file: {e}", 422) from e
            zf.writestr(f"DICOM/IM{n:05d}.dcm", buf_out.getvalue())
    if n == 0:
        raise not_dicom("no DICOM files found (need the 'DICM' preamble)")
    report = {
        "profile": "PS3.15 E.1-1 basic",
        "files": n,
        "skippedNonDicom": skipped,
        "changedTags": dict(sorted(changed.items())),
        "uidsRemapped": len(uids.map),
        "privateTagsRemoved": True,
        "burnedInAnnotationReview": bool(warnings),
        "warnings": warnings[:50],
    }
    return DeidResult(data=out.getvalue(), files=n, report=report)


def _safe_label(name: str) -> str:
    """Skipped-file label for the report without echoing a possibly-PHI file name."""
    ext = os.path.splitext(name)[1][:8]
    return f"<{hashlib.sha256(name.encode()).hexdigest()[:8]}{ext}>"
