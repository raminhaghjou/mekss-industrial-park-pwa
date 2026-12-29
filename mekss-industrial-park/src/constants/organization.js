export const DIRECTOR_POSITIONS = {
  CEO: 'مدیرعامل',
  CHAIRMAN: 'رئیس هیئت مدیره',
  VICE_CHAIRMAN: 'نایب رئیس هیئت مدیره',
  BOARD_MEMBER: 'عضو اصلی هیئت مدیره',
  ALTERNATE_FIRST: 'عضو علی‌البدل اول',
  ALTERNATE_SECOND: 'عضو علی‌البدل دوم',
};

export const INSPECTOR_POSITIONS = {
  INSPECTOR_MAIN: 'بازرس (حسابرس) اصلی',
  INSPECTOR_ALTERNATE: 'بازرس (حسابرس) علی‌البدل',
};

export const officerPositionLabels = { ...DIRECTOR_POSITIONS, ...INSPECTOR_POSITIONS };

export const guildPositionLabels = {
  PRESIDENT: 'رئیس انجمن',
  SECRETARY: 'دبیر',
  BOARD_MEMBER: 'عضو هیئت مدیره',
  INSPECTOR: 'بازرس',
  STAFF: 'کارمند',
  SERVICE_COMPANY_OFFICER: 'مسئول شرکت‌های خدماتی',
};
