// Festivals and days worth a post, for the content calendar. Dates for 2027 come from published festival calendars
// (Telangana holiday list and Hindu panchang, checked 6 Dec 2026); Telangana confirms its gazette in December and
// Islamic dates depend on the moon, so those are marked "may shift". Add PRDS's own dates as studio events.
export interface Festival { date: string; name: string; idea: string; shifts?: boolean }

export const FESTIVALS: Festival[] = [
  { date: '2026-12-25', name: 'Christmas', idea: 'A warm living room with a decorated tree and soft lights' },
  { date: '2027-01-01', name: 'New Year', idea: 'A terrace at midnight with city lights and a calm, celebratory mood' },
  { date: '2027-01-14', name: 'Bhogi', idea: 'Early morning in a courtyard home, bonfire glow and rangoli' },
  { date: '2027-01-15', name: 'Makar Sankranti', idea: 'Kites over a courtyard home, rangoli at the entrance, morning light' },
  { date: '2027-01-26', name: 'Republic Day', idea: 'A contemporary facade with a subtle tricolour accent' },
  { date: '2027-03-06', name: 'Maha Shivaratri', idea: 'A serene prayer room with brass lamps' },
  { date: '2027-03-08', name: "International Women's Day", idea: 'Celebrate the women who design and build with us' },
  { date: '2027-03-10', name: 'Eid ul-Fitr', idea: 'A softly lit home with lanterns and a festive table', shifts: true },
  { date: '2027-03-23', name: 'Holi', idea: 'A bright courtyard with colour powders and white walls' },
  { date: '2027-04-07', name: 'Ugadi', idea: 'A home entrance with mango-leaf toran and a fresh rangoli' },
  { date: '2027-04-15', name: 'Sri Rama Navami', idea: 'A calm prayer corner with flowers and diyas' },
  { date: '2027-05-17', name: 'Bakrid (Eid ul-Adha)', idea: 'A gracious dining room set for family', shifts: true },
  { date: '2027-06-02', name: 'Telangana Formation Day', idea: 'Hyderabad skyline and a home that celebrates Telangana craft' },
  { date: '2027-06-05', name: 'World Environment Day', idea: 'A green courtyard or terrace garden with native plants' },
  { date: '2027-08-15', name: 'Independence Day', idea: 'A contemporary home with a tasteful tricolour detail' },
  { date: '2027-08-17', name: 'Raksha Bandhan', idea: 'Siblings’ corner in a warm family living room' },
  { date: '2027-09-04', name: 'Vinayaka Chavithi', idea: 'An eco-friendly Ganesha in a beautifully lit pooja room' },
  { date: '2027-09-15', name: "Engineers' Day", idea: 'Thank the engineers and site teams who build our designs' },
  { date: '2027-09-29', name: 'Bathukamma begins', idea: 'Bathukamma flowers arranged in a courtyard home' },
  { date: '2027-10-04', name: 'World Architecture Day', idea: 'A signature PRDS facade, sketch beside the finished building' },
  { date: '2027-10-09', name: 'Dussehra', idea: 'An entrance decorated with marigolds and mango leaves' },
  { date: '2027-10-29', name: 'Deepavali', idea: 'Diyas along the steps of a contemporary villa at dusk' },
  { date: '2027-12-25', name: 'Christmas', idea: 'A warm living room with a decorated tree and soft lights' },
]
