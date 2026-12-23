import io
import zipfile

import pydicom
import pytest
from pydicom.dataset import FileDataset, FileMetaDataset
from pydicom.uid import ExplicitVRLittleEndian, generate_uid

from dd_workers.dicom import deidentify_dicom
from dd_workers.errors import WorkerError

STUDY = generate_uid()
SERIES = generate_uid()
FOR = generate_uid()


def make_dcm(i: int, modality: str = "CT") -> bytes:
    meta = FileMetaDataset()
    meta.MediaStorageSOPClassUID = "1.2.840.10008.5.1.4.1.1.2"
    sop = generate_uid()
    meta.MediaStorageSOPInstanceUID = sop
    meta.TransferSyntaxUID = ExplicitVRLittleEndian
    ds = FileDataset(f"f{i}.dcm", {}, file_meta=meta, preamble=b"\0" * 128)
    ds.SOPClassUID = meta.MediaStorageSOPClassUID
    ds.SOPInstanceUID = sop
    ds.StudyInstanceUID = STUDY
    ds.SeriesInstanceUID = SERIES
    ds.FrameOfReferenceUID = FOR
    ds.Modality = modality
    ds.PatientName = "Doe^Jane"
    ds.PatientID = "MRN-12345"
    ds.PatientBirthDate = "19800102"
    ds.PatientAddress = "1 Main St"
    ds.InstitutionName = "Smile Dental Clinic"
    ds.ReferringPhysicianName = "Who^Dr"
    ds.OperatorsName = "Tech^Tom"
    ds.StudyDate = "20260101"
    ds.AccessionNumber = "ACC1"
    ds.InstanceNumber = i
    ds.Rows = 2
    ds.Columns = 2
    ds.BitsAllocated = 16
    ds.BitsStored = 12
    ds.HighBit = 11
    ds.PixelRepresentation = 0
    ds.SamplesPerPixel = 1
    ds.PhotometricInterpretation = "MONOCHROME2"
    ds.PixelData = b"\x01\x00" * 4
    ds.add_new(0x00090010, "LO", "ACME")  # private creator
    ds.add_new(0x00091001, "LO", "Jane Doe secret")
    seq_item = pydicom.Dataset()
    seq_item.ReferencedSOPInstanceUID = sop
    seq_item.ReferencedSOPClassUID = ds.SOPClassUID
    ds.ReferencedImageSequence = pydicom.Sequence([seq_item])
    buf = io.BytesIO()
    ds.save_as(buf, write_like_original=False)
    return buf.getvalue()


def _read_zip(data):
    zf = zipfile.ZipFile(io.BytesIO(data))
    return {n: pydicom.dcmread(io.BytesIO(zf.read(n))) for n in zf.namelist()}


def test_single_file():
    res = deidentify_dicom(make_dcm(1), "Doe_Jane_scan.dcm", case_ref="DF-2026-0001")
    files = _read_zip(res.data)
    assert list(files) == ["DICOM/IM00001.dcm"]  # original (PHI) file name not kept
    ds = files["DICOM/IM00001.dcm"]
    assert str(ds.PatientName) == "DF-2026-0001" and ds.PatientID == "DF-2026-0001"
    assert ds.PatientBirthDate == ""
    for kw in ("PatientAddress", "InstitutionName", "OperatorsName"):
        assert kw not in ds
    assert ds.ReferringPhysicianName == "" and ds.StudyDate == "" and ds.AccessionNumber == ""
    assert (0x0009, 0x1001) not in ds  # private tags gone
    assert ds.PatientIdentityRemoved == "YES"
    assert ds.DeidentificationMethodCodeSequence[0].CodeValue == "113100"
    assert ds.Rows == 2 and ds.PixelData == b"\x01\x00" * 4
    blob = res.data
    for phi in (b"Doe^Jane", b"MRN-12345", b"Smile Dental", b"19800102", b"Jane Doe secret"):
        assert phi not in zipfile.ZipFile(io.BytesIO(blob)).read("DICOM/IM00001.dcm")
    assert res.report["changedTags"]["PatientName"] == 1


def test_zip_series_uids_consistent():
    entries = [(f"Doe Jane/{i}.dcm", make_dcm(i)) for i in range(3)] + [("notes.txt", b"Patient: Jane Doe")]
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        for n, d in entries:
            zf.writestr(n, d)
    res = deidentify_dicom(buf.getvalue(), "study.zip", case_ref="DF-9")
    files = list(_read_zip(res.data).values())
    assert len(files) == 3 and res.files == 3
    assert len(res.report["skippedNonDicom"]) == 1 and "Jane" not in res.report["skippedNonDicom"][0]
    studies = {f.StudyInstanceUID for f in files}
    series = {f.SeriesInstanceUID for f in files}
    assert len(studies) == 1 and len(series) == 1
    assert STUDY not in studies and SERIES not in series
    assert all(f.StudyInstanceUID.startswith("2.25.") for f in files)
    sops = {f.SOPInstanceUID for f in files}
    assert len(sops) == 3
    for f in files:
        assert f.file_meta.MediaStorageSOPInstanceUID == f.SOPInstanceUID
        assert f.ReferencedImageSequence[0].ReferencedSOPInstanceUID == f.SOPInstanceUID  # nested remapped
        assert f.FrameOfReferenceUID == files[0].FrameOfReferenceUID


def test_uid_mapping_not_linkable_across_jobs():
    a = _read_zip(deidentify_dicom(make_dcm(1)).data)
    b = _read_zip(deidentify_dicom(make_dcm(1)).data)
    assert next(iter(a.values())).StudyInstanceUID != next(iter(b.values())).StudyInstanceUID


def test_burn_in_warning():
    res = deidentify_dicom(make_dcm(1, modality="US"))
    assert res.report["burnedInAnnotationReview"] is True


def test_rejects_non_dicom():
    with pytest.raises(WorkerError) as e:
        deidentify_dicom(b"\x89PNG\r\n\x1a\n" + b"0" * 300, "x.png")
    assert e.value.code == "NOT_DICOM"
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("a.txt", "hello")
    with pytest.raises(WorkerError):
        deidentify_dicom(buf.getvalue(), "a.zip")


def test_bad_option():
    with pytest.raises(WorkerError):
        deidentify_dicom(make_dcm(1), remove_tags="everything")
