import { saduLanguage } from "./saduLanguage";
import { teamCatalog } from "./teamCatalog";

const teams: Record<string, string> = {
  abha: "أبها",
  alahli: "الأهلي",
  aldiriyah: "الدرعية",
  alettifaq: "الاتفاق",
  alfaisaly: "الفيصلي",
  alfateh: "الفتح",
  alfayha: "الفيحاء",
  alhazem: "الحزم",
  alittihad: "الاتحاد",
  alkhaleej: "الخليج",
  alkholood: "الخلود",
  alnassr: "النصر",
  alqadsiah: "القادسية",
  alriyadh: "الرياض",
  alshabab: "الشباب",
  altaawoun: "التعاون",
  neomsc: "نيوم",
  neom: "نيوم",
  damac: "ضمك",
  alokhdood: "الأخدود",
  alwehda: "الوحدة",
  alraed: "الرائد",
  altaee: "الطائي",
  alorobah: "العروبة",
  alnajma: "النجمة",
  aljabalain: "الجبلين",
  alakhdoud: "الأخدود",
  alshamal: "الشمال",
  shababalahli: "شباب الأهلي",
  alsadd: "السد",
  alduhail: "الدحيل",
  algharafa: "الغرافة",
  alrayyan: "الريان",
  alwasl: "الوصل",
  alain: "العين",
  sharjah: "الشارقة",
  alsharjah: "الشارقة",
  esteghlal: "الاستقلال",
  persepolis: "بيرسبوليس",
  tractor: "تراكتور",
  alshorta: "الشرطة",
  nasaf: "ناساف",
  pakhtakor: "باختاكور",
  alwahda: "الوحدة",
  alnasr: "النصر",
  alhilal: "الهلال",
  aladalah: "العدالة",
  alanwar: "الأنوار",
  albukayriyah: "البكيرية",
  altai: "الطائي",
  alula: "العلا",
  alzulfi: "الزلفي",
  jeddah: "جدة",
};

const venues: Record<string, string> = {
  "kingdom arena": "المملكة أرينا",
  "king fahd international stadium": "استاد الملك فهد الدولي",
  "king fahd sports city": "استاد الملك فهد الدولي",
  "al bayt stadium": "استاد البيت",
  "prince faisal bin fahd stadium": "استاد الأمير فيصل بن فهد",
  "al awwal park": "الأول بارك",
  "king abdullah sports city": "مدينة الملك عبدالله الرياضية",
  "mrsool park": "مرسول بارك",
  "al majma'a sport city stadium": "مدينة المجمعة الرياضية",
  "prince abdullah al faisal stadium": "استاد الأمير عبدالله الفيصل",
  "prince mohamed bin fahd stadium": "استاد الأمير محمد بن فهد",
  "king abdulaziz stadium": "استاد الملك عبدالعزيز",
};

const key = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
const venueByKey = new Map(Object.keys(venues).map((name) => [key(name), venues[name]]));

const byId = new Map<string, string>();
/** For a name that comes without an id: a player's country. */
const byName = new Map<string, string>();
for (const country of teamCatalog) {
  for (const team of country.teams) {
    byId.set(String(team.id), team.ar);
    byName.set(key(team.en), team.ar);
  }
}

/** Arabic team name: by ESPN id from the team catalogue first, then by the English name. In English, ESPN's name. */
export const teamName = (name: string, id?: string) =>
  saduLanguage() === "en" ? name : (id && byId.get(id)) || teams[key(name)] || byName.get(key(name)) || name;

export const venueName = (name: string) => (saduLanguage() === "en" ? name : venueByKey.get(key(name)) || name);
