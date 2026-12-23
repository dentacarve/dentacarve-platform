import type { HelpUi } from '../types';

export const ui: HelpUi = {
  centreTitle: 'DentaCarve help centre',
  centreLead:
    'Step-by-step guides and short videos for every part of DentaCarve: the phone app, the website, the designer workspace and the admin console.',
  audience: {
    dentist: {
      title: 'For dentists and clinics',
      lead: 'Send a case, chat with your designer, check the 3D design, approve, pay and download your print-ready files.',
    },
    designer: {
      title: 'For designers and QC',
      lead: 'Take cases, read the brief, upload your exocad design, pass quality control and track your earnings.',
    },
    admin: {
      title: 'For admins',
      lead: 'Run the platform: cases, designers, payments, prices, plans, settings, notifications and reports.',
    },
  },
  platform: { app: 'Phone app', web: 'Website' },
  needs: 'Before you start',
  steps: 'Steps',
  tips: 'Good to know',
  watch: 'Watch the video',
  printable: 'Printable guide (PDF)',
  videoKicker: 'DentaCarve how-to',
  videoOutro: 'That’s it. Find more guides and videos in the DentaCarve help centre.',
  stepOf: 'Step {{n}} of {{total}}',
};
