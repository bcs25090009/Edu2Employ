import { InterviewDifficulty, InterviewIndustryId, Language } from '../types';

export interface IndustryJobPreset {
  id: string;
  label: Record<Language, string>;
  focusAreas: string;
}

export interface IndustryCatalogEntry {
  id: InterviewIndustryId;
  label: Record<Language, string>;
  jobs: IndustryJobPreset[];
}

export const INTERVIEW_INDUSTRIES: IndustryCatalogEntry[] = [
  {
    id: 'it',
    label: {
      zh: '信息技术 (IT)',
      en: 'IT & Technology',
      ms: 'IT & Teknologi',
    },
    jobs: [
      {
        id: 'junior_software_dev',
        label: {
          zh: '初级软件开发工程师',
          en: 'Junior Software Developer',
          ms: 'Pembangun Perisian Junior',
        },
        focusAreas:
          'Programming basics, code logic, debugging, databases/SQL, version control, and clear team communication',
      },
      {
        id: 'software_dev',
        label: {
          zh: '软件开发工程师',
          en: 'Software Developer',
          ms: 'Pembangun Perisian',
        },
        focusAreas:
          'Technical knowledge, programming concepts, problem-solving, project experience, and code quality',
      },
      {
        id: 'it_support_assistant',
        label: {
          zh: 'IT 支持助理',
          en: 'IT Support Assistant',
          ms: 'Pembantu Sokongan IT',
        },
        focusAreas:
          'Troubleshooting hardware/software issues, ticketing systems, step-by-step user help, and networking basics',
      },
      {
        id: 'qa_tester',
        label: {
          zh: 'QA / 软件测试工程师',
          en: 'QA & Test Automation',
          ms: 'Jurutera QA & Pengujian',
        },
        focusAreas:
          'Test cases, bug reporting, reproducing issues accurately, regression checks, and clear written notes',
      },
      {
        id: 'data_analyst',
        label: {
          zh: '数据分析师',
          en: 'Data Analyst',
          ms: 'Penganalisis Data',
        },
        focusAreas:
          'SQL queries, spreadsheets, data cleaning accuracy, reporting charts, and explaining findings simply',
      },
    ],
  },
  {
    id: 'retail',
    label: {
      zh: '零售与门店 (Retail)',
      en: 'Retail',
      ms: 'Runcit',
    },
    jobs: [
      {
        id: 'sales_assistant',
        label: {
          zh: '销售助理',
          en: 'Sales Assistant',
          ms: 'Pembantu Jualan',
        },
        focusAreas:
          'Customer interaction, product knowledge, helping shoppers find items, point-of-sale checkout, and teamwork',
      },
      {
        id: 'store_assistant',
        label: {
          zh: '门店理货与店务助理',
          en: 'Store Assistant',
          ms: 'Pembantu Kedai',
        },
        focusAreas:
          'Stock replenishment, organizing shelves cleanly, price tagging accuracy, store safety, and helping customers',
      },
    ],
  },
  {
    id: 'food_beverage',
    label: {
      zh: '餐饮服务 (F&B)',
      en: 'Food & Beverage',
      ms: 'Makanan & Minuman (F&B)',
    },
    jobs: [
      {
        id: 'barista',
        label: {
          zh: '咖啡师 (Barista)',
          en: 'Barista',
          ms: 'Barista',
        },
        focusAreas:
          'Preparing coffee/drink orders accurately, customer service, handling busy rush periods calmly, hygiene, and handling customer complaints',
      },
      {
        id: 'service_crew',
        label: {
          zh: '餐厅服务员',
          en: 'Service Crew',
          ms: 'Kru Perkhidmatan',
        },
        focusAreas:
          'Taking and serving orders accurately, table cleanliness, food safety, peak-hour teamwork, and polite customer help',
      },
    ],
  },
  {
    id: 'administration',
    label: {
      zh: '行政与文职 (Administration)',
      en: 'Administration',
      ms: 'Pentadbiran',
    },
    jobs: [
      {
        id: 'admin_assistant',
        label: {
          zh: '行政助理',
          en: 'Admin Assistant',
          ms: 'Pembantu Tadbir',
        },
        focusAreas:
          'Document management, filing and scheduling, written email communication, office organization, and attention to detail',
      },
      {
        id: 'data_entry_clerk',
        label: {
          zh: '数据录入员',
          en: 'Data Entry Clerk',
          ms: 'Kerani Kemasukan Data',
        },
        focusAreas:
          'Fast and accurate typing, checking spreadsheets for errors, following data privacy rules, and meeting routine deadlines',
      },
    ],
  },
  {
    id: 'hospitality',
    label: {
      zh: '酒店与接待 (Hospitality)',
      en: 'Hospitality',
      ms: 'Hospitaliti',
    },
    jobs: [
      {
        id: 'hotel_receptionist',
        label: {
          zh: '酒店前台接待员',
          en: 'Hotel Receptionist',
          ms: 'Penyambut Tetamu Hotel',
        },
        focusAreas:
          'Guest check-in and check-out procedures, booking systems, answering guest questions politely, and resolving room issues calmly',
      },
      {
        id: 'hotel_assistant',
        label: {
          zh: '酒店运营助理',
          en: 'Hotel Assistant',
          ms: 'Pembantu Hotel',
        },
        focusAreas:
          'Assisting guests with directions/requests, coordinating with housekeeping/front desk, room readiness checks, and reliability',
      },
    ],
  },
  {
    id: 'customer_service',
    label: {
      zh: '客户服务 (Customer Service)',
      en: 'Customer Service',
      ms: 'Khidmat Pelanggan',
    },
    jobs: [
      {
        id: 'customer_service_rep',
        label: {
          zh: '客户服务专员',
          en: 'Customer Service Representative',
          ms: 'Wakil Khidmat Pelanggan',
        },
        focusAreas:
          'Active listening, answering inquiries via chat/email/phone, solving customer problems step by step, de-escalating complaints, and logging tickets',
      },
    ],
  },
  {
    id: 'marketing',
    label: {
      zh: '市场营销 (Marketing)',
      en: 'Marketing',
      ms: 'Pemasaran',
    },
    jobs: [
      {
        id: 'digital_marketing_assistant',
        label: {
          zh: '数字营销助理',
          en: 'Digital Marketing Assistant',
          ms: 'Pembantu Pemasaran Digital',
        },
        focusAreas:
          'Scheduling social media posts, checking campaign analytics, writing clear short captions, organizing content calendars, and teamwork',
      },
    ],
  },
  {
    id: 'other',
    label: {
      zh: '其他 / 自定义职位',
      en: 'Other / Custom Job Title',
      ms: 'Lain-lain / Jawatan Tersuai',
    },
    jobs: [
      {
        id: 'custom_job',
        label: {
          zh: '输入我的目标职位',
          en: 'Custom Job Title',
          ms: 'Nama Jawatan Tersuai',
        },
        focusAreas: 'Role-specific practical duties, problem-solving, reliability, and clear communication',
      },
    ],
  },
];

export const INTERVIEW_DIFFICULTY_OPTIONS: Array<{
  id: InterviewDifficulty;
  label: Record<Language, string>;
  hint: Record<Language, string>;
}> = [
  {
    id: 'beginner',
    label: { zh: '初级 (Beginner)', en: 'Beginner', ms: 'Asas (Beginner)' },
    hint: {
      zh: '适合新手与入门岗位的基础问题',
      en: 'Basic questions for entry-level applicants',
      ms: 'Soalan asas untuk pemohon peringkat permulaan',
    },
  },
  {
    id: 'intermediate',
    label: { zh: '中级 (Intermediate)', en: 'Intermediate', ms: 'Pertengahan (Intermediate)' },
    hint: {
      zh: '需要结合例子与简单解释的问题',
      en: 'Questions requiring examples and explanations',
      ms: 'Soalan yang memerlukan contoh dan penjelasan',
    },
  },
  {
    id: 'advanced',
    label: { zh: '进阶 (Advanced)', en: 'Advanced', ms: 'Lanjutan (Advanced)' },
    hint: {
      zh: '更具挑战性的实际工作情景题',
      en: 'More challenging job-related situations',
      ms: 'Situasi kerja yang lebih mencabar',
    },
  },
];

export function isTechnicalIndustry(industryId?: string, roleTitle?: string): boolean {
  if (industryId === 'it') return true;
  const lower = (roleTitle || '').toLowerCase();
  return /\b(software|developer|programmer|engineer|qa|tester|data analyst|cyber|it support|devops|frontend|backend|full[- ]?stack|python|sql)\b/.test(
    lower,
  );
}

export function findIndustryAndJobPreset(industryId?: string, jobId?: string) {
  const industry =
    INTERVIEW_INDUSTRIES.find((ind) => ind.id === industryId) ?? INTERVIEW_INDUSTRIES[0];
  const job = industry.jobs.find((j) => j.id === jobId) ?? industry.jobs[0];
  return { industry, job };
}
