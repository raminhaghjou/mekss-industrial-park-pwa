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
  PRESIDENT: 'مدیرعامل انجمن',
  SECRETARY: 'دبیر',
  BOARD_MEMBER: 'عضو هیئت مدیره',
  INSPECTOR: 'بازرس',
  STAFF: 'کارمند',
  SERVICE_COMPANY_OFFICER: 'مسئول شرکت‌های خدماتی',
};

export const END_REASONS = {
  TERM_ENDED: 'پایان دورهٔ مأموریت',
  RESIGNED: 'استعفا',
  DISMISSED: 'عزل',
  DECEASED: 'فوت',
  MISTAKE: 'ثبت اشتباه',
  OTHER: 'سایر',
};

export const DOCUMENT_KINDS = {
  ASSEMBLY_NOTICE: 'آگهی دعوت مجمع',
  ASSEMBLY_MINUTES: 'صورتجلسهٔ مجمع عمومی',
  BOARD_MINUTES: 'صورتجلسهٔ هیات مدیره',
  FINANCIAL_STATEMENT: 'صورت‌های مالی',
  INSPECTOR_REPORT: 'گزارش بازرس (حسابرس)',
  OTHER: 'سایر اسناد',
};
