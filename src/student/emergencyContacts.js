// Awareness Hub ke contacts. Number badalna ho to sirf yahi file edit karo.
// phone: '' ka matlab number abhi college se milna baaki hai.

// 2 step wali emergency call
export const POLICE = {
  id: 'police',
  label: 'Police / Emergency',
  note: 'For a crime or a threat to life.',
  phone: '112',
};

// Campus contacts
export const CONTACTS = [
  {
    id: 'security',
    label: 'Campus security',
    note: 'Immediate safety problems on campus.',
    phone: '+919372873221',
  },
  {
    id: 'staff',
    label: 'College staff',
    note: 'Help and guidance from staff.',
    phone: '+917400280284',
  },
  {
    id: 'head',
    label: 'Principal’s office',
    note: 'Serious matters that need senior attention.',
    phone: '+918591223760',
  },
  {
    id: 'grievance',
    label: 'Student grievance cell',
    note: 'Complaints that need a formal review.',
    phone: '',
  },
];

// National helplines
export const HELPLINES = [
  {
    id: 'telemanas',
    label: 'Tele-MANAS',
    note: 'Free mental health support, 24x7.',
    phone: '14416',
  },
  {
    id: 'women',
    label: 'Women helpline',
    note: 'Support for women in distress.',
    phone: '181',
  },
];

export const telLink = (phone) => 'tel:' + phone.replace(/[^+\d]/g, '');