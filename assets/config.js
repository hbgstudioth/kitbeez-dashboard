/* Settings you may want to change. */
window.KB_CONFIG = {
  monthlyTarget: 12000000,   // revenue target per month (THB)
  refreshMinutes: 5,         // how often an open page checks the sheet

  // Web address of the Apps Script on the monthly file (ends with /exec). Empty = the form can copy a row but not save it.
  entryUrl: '',

  // Photo files are assets/hosts/<photo>.webp (portrait) and <photo>-s.webp (square face).
  // face = where the face is in the portrait (left%, top%), so it is never cropped out.
  // The key is the name in the sheet, in lower case. A host without a photo shows initials.
  hosts: {
    'nali': { photo: 'nali', face: '20% 17%' },
    'film': { photo: 'film', face: '48% 25%', level: 'S level' },
    'baimint': { photo: 'baimint', face: '51% 27%', level: 'S level' },
    'shin': { photo: 'shin', face: '47% 24%', level: 'D level' },
    'far2': { photo: 'far2', face: '47% 27%', level: 'B level', alias: 'Fahz' },
    'meaw': { photo: 'meaw', face: '49% 22%', level: 'D level' },
    'mint': { photo: 'mint', face: '47% 30%', level: 'D level' },
    'kao': { photo: 'kao', face: '55% 36%' },
    'ploy': { photo: 'ploy', face: '61% 42%', level: 'D level', alias: 'Ploy Mai' },
    'beer': { photo: 'beer', face: '48% 38%' },
    'mook': { photo: 'mook', face: '50% 34%', level: 'D level' },
    'taengmo': { photo: 'taengmo', face: '34% 27%', level: 'D level' },
    'noey': { photo: 'noey', face: '43% 36%' },
    'bam': { photo: 'bam', face: '51% 23%' },
    'lookaew': { photo: 'lookaew', face: '69% 25%' },
    'noina': { photo: 'noina', face: '37% 46%' },
    'aerk': { photo: 'aerk', face: '56% 27%' },
    'mint2': { photo: 'mint2', face: '68% 28%' },
    'night': { photo: 'night', face: '54% 42%' },
    'cinny': { photo: 'cinny', face: '68% 37%' },
    'fern': { photo: 'fern', face: '33% 41%' },
    'peach': { photo: 'peach', face: '51% 37%' },
    'guitar': { photo: 'guitar', face: '67% 38%' },
    'mari': { photo: 'mari', face: '47% 27%' },
    'pocky': { photo: 'pocky', face: '40% 26%' },
    'gaem': { photo: 'gaem', face: '49% 32%' },
    'tong': { photo: 'tong', face: '54% 28%' },
    'mink': { photo: 'mink', face: '41% 36%' },
    'min': { photo: 'min', face: '38% 41%', level: 'B level' },
    'lemon': { photo: 'lemon', face: '47% 37%' },
    'neua': { photo: 'neua', face: '40% 41%' },
    "p'mai": { photo: 'pmai', face: '46% 35%' },
    'muay': { photo: 'muay', face: '57% 39%' },
    'aom': { photo: 'aom', face: '43% 45%' },
    'cream': { photo: 'cream', face: '46% 37%' },
    'phi': { photo: 'phi', face: '50% 5%', level: 'D level' }
  }
};
