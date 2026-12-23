import type { ManualContent, ScreenDoc } from '../types';

/**
 * Team manual: the designer workspace (designers and QC reviewers), website only.
 * Plain-language explanations of every numbered button. Rules: ../WRITING.md.
 */

/* ───────────── Buttons shared by every case workbench screen ───────────── */

const workbenchCtas: ScreenDoc['ctas'] = {
  'My queue': {
    does: 'Takes you back to your list of cases. Nothing on this case changes.',
    to: 'web-queue',
  },
  Pause: {
    does: 'Stops your own work timer while you take a break; press it again (it then says "Resume") to carry on. It does not stop the case deadline clock.',
  },
  Resume: {
    does: 'Starts your own work timer again after a pause.',
  },
  Occlusal: { does: 'Turns the 3D model so you look at it from the biting side (from above).' },
  Buccal: { does: 'Turns the 3D model so you look at it from the cheek side.' },
  Lingual: { does: 'Turns the 3D model so you look at it from the tongue side.' },
  'Margin line follows the prep, no gaps or overhangs': {
    does: 'One line of your self-check list. Tick each line only when it is really true for your design. You must tick every line not marked "(optional)" before you can send to QC.',
  },
  'Show *': {
    does: 'Shows or hides this scan file (for example the prepared arch, opposing arch or bite) in the 3D viewer.',
  },
  'Show design version': {
    does: 'Shows or hides your last uploaded design on top of the scans in the 3D viewer.',
  },
  'I used the AI draft as the starting point': {
    does: 'Switch this on if you started your design from the AI draft. It is saved with your draft when you send it to QC. Please be honest; it helps us improve the AI.',
  },
  Play: {
    does: 'Plays the doctor’s voice note right here on the page.',
  },
  'Download Photo': {
    does: 'Downloads the photo the doctor attached to the change request, so you can look at it on your computer.',
  },
  'Download *': {
    does: 'Downloads this scan file to your computer so you can open it in exocad. Every download is recorded.',
  },
  'Internal (*': {
    does: 'Shows the notes only the team can see, for example a QC reviewer’s reasons for sending a design back.',
  },
  'Customer (*': {
    does: 'Shows the notes the doctor can see, including the doctor’s own comments.',
  },
  Note: {
    does: 'Type a note about this case here.',
  },
  'Note visibility': {
    does: 'Choose who can read your note: "Internal (staff only)" stays with the team, "Customer-visible" can be read by the doctor.',
  },
  'Add note': {
    does: 'Saves your note on the case. If you chose "Customer-visible", the doctor can read it.',
  },
  Rebuild: {
    does: 'Runs the AI pre-check on the scans again. Only needed if the scans have changed; it is normally built for you.',
  },
  'Choose files': {
    does: 'Opens your computer’s file picker so you can pick the exocad ZIP or the design files. You can also drag them onto the box. The ZIP is opened in your browser and each file is labelled for you (Crown, Die, Model base…).',
  },
  'Note for this draft (shown to the doctor)': {
    does: 'Optional message about this draft. The doctor sees it together with the design.',
  },
  'Send to QC': {
    does: 'Sends your uploaded design to a second person for the quality check. It only works when the required self-check lines are ticked and the files have finished uploading; the line under the button tells you what is still missing.',
  },
  'Ask for clarification': {
    does: 'Opens a small box where you write your question for the doctor. When you press "Send question", the case goes on hold, the deadline clock pauses and the doctor is told.',
  },
};

export const content: ManualContent = {
  intro:
    'This guide is for the people who design cases (designers) and the people who check those designs (QC reviewers). Everything happens on the DentaCarve website in the "Designer workspace". A designer takes a case from "My queue", downloads the scans, designs the tooth in exocad on their own computer, uploads the files and sends them to QC. A QC reviewer then passes the design (it goes on to the doctor) or fails it (it goes back to the designer). Designers never see the patient’s name or the clinic’s contact details, only a case ID. Each numbered box on a screenshot is explained under the picture.',
  sections: {
    'Getting around':
      'After signing in, a designer lands on "My queue". The left menu takes you to your queue and your earnings. A QC reviewer lands on "QC review" instead. At the bottom of the left menu are the Help centre and the language choice; your name at the top right lets you sign out.',
    'Working on a case':
      'Every case opens in the same "workbench" page: the doctor’s instructions and scans on the left, the 3D viewer and notes in the middle, and the self-check, upload and "Send to QC" on the right. The pictures below show the same page at different moments: a brand-new case, a case being designed, a case where the doctor asked for changes, a case waiting for the doctor’s answer, and a case already sent to the doctor.',
    'Quality check':
      'Every design is checked by a second person before the doctor sees it. This is called QC (quality check). Nobody may check a design they made themselves (the "four-eyes rule"). These screens are what a QC reviewer sees.',
    Earnings:
      'Designers can see what they have earned per case, what is still waiting and what has already been paid, and can download a monthly statement as a PDF.',
  },
  common: {
    'DentaCarve Designer workspace': {
      does: 'The DentaCarve logo. Takes you back to your Queue.',
      to: 'web-queue',
    },
    'Account menu for*': {
      does: 'Your name. Click it to see your name, email and role, and to "Sign out".',
    },
    'My queue': {
      does: 'Opens your list of cases ("My queue").',
      to: 'web-queue',
    },
    'My earnings': {
      does: 'Opens your earnings page.',
      to: 'web-earnings',
    },
    'QC review': {
      does: 'Opens the quality check list (for QC reviewers).',
      to: 'web-qc',
    },
    'Help centre': {
      does: 'Opens the step-by-step help guides for designers in a help page.',
    },
    'Change language': {
      does: 'Choose the language of the workspace. The page changes to that language right away.',
    },
  },
  screens: {
    'web-queue': {
      purpose:
        'Your home page as a designer. It lists every case assigned to you and the unclaimed cases that match your skills, with the one that has the least time left at the top. The cards at the top show how busy you are and how many cases are close to their deadline ("At risk").',
      reach: 'Sign in as a designer, or click "My queue" in the left menu.',
      ctas: {
        'Get next case': {
          does: 'Gives you the next waiting case that matches your skills and opens it. It does not work if you are off shift or already at your case limit; a message tells you why.',
          to: 'web-case-assigned',
        },
        Tier: {
          does: 'Shows only cases of one speed tier (for example Standard or Rush). The tier is the speed the doctor paid for.',
        },
        'Case type': {
          does: 'Shows only one kind of case, for example crowns.',
        },
        Status: {
          does: 'Choose "Mine + unclaimed", only cases "Assigned to me", or only "Unclaimed (matches my skills)".',
        },
        Open: {
          does: 'Opens the case in the workbench so you can work on it. Opening a new case for the first time starts the design (its status becomes "In design").',
          to: 'web-case-in-design',
        },
      },
      tips: [
        'The "Due in" column is the deadline clock (also called the SLA). Red means the case is late.',
        'Further down the page are "Revisions waiting" (changes the doctor asked for) and "QC returned" (designs the quality check sent back to you).',
        'On an unclaimed case you will see "Claim" instead of "Open"; it makes the case yours and opens it.',
      ],
    },
    'web-case-assigned': {
      purpose:
        'A case that was just given to you. As soon as you open it, it moves to "In design" and you can start: read the doctor’s instructions, listen to voice notes, download the scans, then design in exocad.',
      reach: 'Click "Open" on a case marked "Assigned to you" in "My queue", or use "Get next case".',
      ctas: {
        ...workbenchCtas,
        Play: {
          does: 'Plays the doctor’s voice note (under "From the doctor") right here on the page.',
        },
      },
      tips: [
        'The green bar at the top reminds you that the patient’s identity is hidden and every file you open is recorded.',
        'Read the "Rx" card (the doctor’s prescription: material, shade and so on) and the "Tooth chart" before you start.',
      ],
    },
    'web-case-in-design': {
      purpose:
        'The workbench while you are designing. When your design is ready in exocad, upload the files on the right, tick the self-check and press "Send to QC".',
      reach: 'Click "Open" on a case marked "In design · you" in "My queue".',
      ctas: workbenchCtas,
      tips: [
        'Export the whole case from exocad as one ZIP and do not rename the files inside. Wait until every uploaded file shows a green tick.',
        'Stuck because something is missing or unclear? Use "Ask for clarification" instead of guessing.',
      ],
    },
    'web-case-revision': {
      purpose:
        'The doctor looked at your design and asked for changes. The "Change requests" card on the right shows what they want, with any voice note, photo and numbered pins on the 3D model. Make the changes in exocad, upload the new files and send them to QC again.',
      reach: 'Click "Open" on a case marked "Revision" in "My queue" (listed under "Revisions waiting").',
      ctas: {
        ...workbenchCtas,
        Play: {
          does: 'Plays the voice note the doctor recorded with this change request.',
        },
      },
      tips: [
        'The numbered pins on the 3D model match the numbered comments under the viewer: each is a spot the doctor marked.',
        'A revision has its own, shorter deadline. Check the clock at the top.',
      ],
    },
    'web-case-on-hold': {
      purpose:
        'You asked the doctor a question, so the case is on hold and the deadline clock is paused. When the doctor answers, the case comes back to you automatically and the clock runs again.',
      reach: 'Press "Ask for clarification" on a case, or open a case marked "Waiting for dentist" in "My queue".',
      ctas: {
        ...workbenchCtas,
        'Back to design': {
          does: 'Use this if you already have the answer (for example in the chat). The case goes back to "In design" and the deadline clock starts again.',
        },
        'Send to QC': {
          does: 'Stays greyed out while the case is on hold. Press "Back to design" first, or wait for the doctor’s answer.',
        },
      },
    },
    'web-case-preview': {
      purpose:
        'Your design passed QC and is now with the doctor for review. You can still look at everything, but there is nothing to send until the doctor approves or asks for changes. The "Doctor approval" card tells you where it stands.',
      reach: 'Open the case from a notification or from its link after it has passed QC.',
      ctas: {
        ...workbenchCtas,
        'Send to QC': {
          does: 'Greyed out here, because the design is already with the doctor. If the doctor asks for changes, the case comes back to you and you can send again.',
        },
      },
      tips: [
        'Scroll down to "Draft history" to see every draft you sent and the doctor’s answer, and to "Chat with the doctor" to message the doctor about this case.',
      ],
    },
    'web-qc': {
      purpose:
        'The QC reviewer’s home page. "Your reviews" are the cases you are already checking. "Waiting for QC" are new designs nobody has picked up yet.',
      reach: 'Sign in as a QC reviewer, or click "QC review" in the left menu.',
      ctas: {
        Review: {
          does: 'Opens the case so you can check the design and pass or fail it.',
          to: 'web-qc-review',
        },
        Take: {
          does: 'Makes this case yours to check, so no other reviewer picks it, and opens it.',
          to: 'web-qc-review',
        },
      },
      tips: ['You never see designs you made yourself in "Waiting for QC".'],
    },
    'web-qc-review': {
      purpose:
        'Check one design against the checklist and the doctor’s prescription (Rx), then pass it or send it back to the designer. "Previous reviews" shows earlier QC results on the same case.',
      reach: 'Click "Review" or "Take" on the QC review list.',
      ctas: {
        'Margin line follows the prep, no gaps or overhangs': {
          does: 'One checklist line. Tick each line that passes. Any line marked "Required" that you leave unticked is automatically added as a reason to fail.',
        },
        Margin: { does: 'Fail reason: the margin line is wrong. Click to add or remove it.' },
        Thickness: { does: 'Fail reason: the material is too thin. Click to add or remove it.' },
        Contacts: {
          does: 'Fail reason: contacts with the neighbouring teeth are wrong. Click to add or remove it.',
        },
        Occlusion: {
          does: 'Fail reason: the bite against the opposing teeth is wrong. Click to add or remove it.',
        },
        'Mesh error': {
          does: 'Fail reason: the 3D file itself is broken (holes or errors). Click to add or remove it.',
        },
        'Rx mismatch': {
          does: 'Fail reason: the design does not match what the doctor ordered (material, shade, type). Click to add or remove it.',
        },
        'File naming': {
          does: 'Fail reason: files are missing or named wrongly. Click to add or remove it.',
        },
        'Note for the designer': {
          does: 'Explain what to fix. Required when you fail a design. Only the team sees it, never the doctor.',
        },
        Fail: {
          does: 'Sends the design back to the designer with your reasons and note. The designer is notified and finds it under "QC returned".',
        },
        Pass: {
          does: 'Approves the design. A preview is built and the doctor gets it to review. Only works when every required line is ticked.',
        },
      },
      tips: ['Be specific in your note, for example which tooth and what to change.'],
    },
    'web-earnings': {
      purpose:
        'Shows what you have earned. The cards show money "Pending" (earned but not yet approved for payout), "Approved" (goes out in the next payout) and "Paid" (already in your account). Below is the full list of entries and a monthly statement.',
      reach: 'Click "My earnings" in the left menu.',
      ctas: {
        Status: {
          does: 'Shows only one kind of entry in the list: Pending, Approved, Paid or Void.',
        },
        Month: {
          does: 'Pick the month you want to see in the monthly statement.',
        },
        PDF: {
          does: 'Opens the statement for the chosen month as a PDF in a new tab, so you can save or print it.',
        },
      },
      tips: ['Adjustments and reversals made by the team also appear in the list.'],
    },
  },
};
