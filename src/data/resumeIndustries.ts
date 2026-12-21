import { Language, ResumeIndustryId, SavedJobPrepProfile } from '../types';

export interface ResumeJobPreset {
  id: string;
  label: Record<Language, string>;
  coreSkills: string[];
  toolSkills: string[];
  bullets: Record<Language, string[]>;
  summary: Record<Language, string>;
  placeholders: {
    expTitle: string;
    expOrg: string;
    expRaw: string;
    expBullets: string;
    education: string;
    certifications: string;
    projects: string;
    achievements: string;
    portfolio: string;
    summary: string;
  };
}

export interface ResumeIndustryEntry {
  id: ResumeIndustryId;
  label: Record<Language, string>;
  projectsRelevantByDefault: boolean;
  jobs: ResumeJobPreset[];
}

export interface ResolvedResumeRoleProfile {
  industryId: ResumeIndustryId | '';
  effectiveJobTitle: string;
  isTechRole: boolean;
  projectsRelevantByDefault: boolean;
  coreSkillsHeading: Record<Language, string>;
  toolSkillsHeading: Record<Language, string>;
  coreSkills: string[];
  toolSkills: string[];
  bullets: Record<Language, string[]>;
  summary: Record<Language, string>;
  placeholders: ResumeJobPreset['placeholders'];
}

export const RESUME_INDUSTRIES: ResumeIndustryEntry[] = [
  {
    id: 'it',
    label: {
      zh: '信息技术 (Information Technology)',
      en: 'Information Technology',
      ms: 'Teknologi Maklumat (IT)',
    },
    projectsRelevantByDefault: true,
    jobs: [
      {
        id: 'software_developer',
        label: { zh: '软件开发工程师', en: 'Software Developer', ms: 'Pembangun Perisian' },
        coreSkills: [
          'Python',
          'TypeScript',
          'JavaScript',
          'Java',
          'SQL',
          'HTML / CSS',
          'REST APIs',
          'Unit Testing',
          'Debugging',
        ],
        toolSkills: ['React', 'Node.js', 'Git', 'PostgreSQL', 'Docker', 'Linux', 'Postman', 'GitHub Actions'],
        bullets: {
          zh: [
            '使用 TypeScript 与 REST API 设计并实现模块化接口，编写单元测试覆盖核心边界条件。',
            '优化重复数据处理逻辑与数据库查询，将接口平均响应耗时降低 [X]%。',
            '使用 Git 分支规范与自动化 Lint 检查流程，保持代码库稳定提交。',
            '编写清晰的接口文档与本地环境启动指南，减少团队协作沟通成本。',
          ],
          en: [
            'Designed and implemented modular REST API endpoints with unit tests covering edge-case inputs.',
            'Refactored data-processing logic and database queries, reducing average response latency by [X]%.',
            'Maintained clean Git workflows and automated lint checks to prevent regressions on merge.',
            'Authored clear API documentation and setup guides to support smooth team handoffs.',
          ],
          ms: [
            'Mereka bentuk dan membina titik akhir REST API modular beserta ujian unit untuk kes sempadan.',
            'Menambah baik logik pemprosesan data dan pertanyaan pangkalan data, mengurangkan kelewatan purata sebanyak [X]%.',
            'Mengekalkan aliran kerja Git yang kemas dan semakan lint automatik sebelum penggabungan kod.',
            'Menulis dokumentasi API dan panduan pemasangan yang jelas untuk memudahkan kerjasama pasukan.',
          ],
        },
        summary: {
          zh: '注重代码可读性与系统稳定性的软件开发求职者，熟悉主流编程语言、数据库与 Git 协作流程，擅长按书面规范拆解任务并交付可靠代码。',
          en: 'Detail-focused Software Developer with strong foundations in modern programming, SQL, and Git workflows. Skilled at turning clear specifications into clean, tested code and dependable documentation.',
          ms: 'Pembangun Perisian yang teliti dengan asas kukuh dalam pengaturcaraan moden, SQL, dan aliran kerja Git. Mahir menukar spesifikasi jelas kepada kod bersih dan dokumentasi yang teratur.',
        },
        placeholders: {
          expTitle: 'e.g., Course Scheduler Web App · Software Developer',
          expOrg: 'e.g., University Final Year Project / Tech Internship',
          expRaw: 'e.g., Built 3 REST endpoints in TypeScript, wrote unit tests, and fixed login validation bugs.',
          expBullets: 'One bullet per line, e.g.:\nBuilt REST API endpoints and wrote unit tests covering form validation edge cases.',
          education: 'e.g., B.S. in Computer Science, UTS · 2022 - 2026',
          certifications: 'e.g., AWS Cloud Practitioner, CompTIA A+, freeCodeCamp JS',
          projects: 'e.g., Personal Task Tracker Web App — Built with React, TypeScript, and SQLite.',
          achievements: 'e.g., Dean’s List (2025) or Hackathon Finalist for Accessibility App.',
          portfolio: 'github.com/your-username',
          summary: 'e.g., Detail-focused developer experienced in TypeScript, Python, and SQL with a focus on clean code and testing.',
        },
      },
      {
        id: 'it_support_assistant',
        label: { zh: 'IT 技术支持助理', en: 'IT Support Assistant', ms: 'Pembantu Sokongan IT' },
        coreSkills: [
          'Hardware Troubleshooting',
          'Software Installation',
          'Ticket Triage',
          'Basic Networking (TCP/IP)',
          'Written Documentation',
          'User Support',
          'System Updates',
        ],
        toolSkills: ['Windows OS', 'Linux', 'Active Directory', 'Remote Desktop', 'Jira Service Desk', 'Microsoft 365'],
        bullets: {
          zh: [
            '按标准排错清单协助处理硬件、账号权限与软件配置问题，清晰记录解决步骤。',
            '编写常见故障自查指南（Runbook），帮助用户按步骤快速解决高频问题。',
            '协助检查并更新电脑系统与常用办公软件，确保设备运行稳定。',
          ],
          en: [
            'Troubleshot hardware, account access, and software setup requests using clear step-by-step checklists.',
            'Documented troubleshooting steps and common fixes clearly so staff could resolve routine issues faster.',
            'Verified workstation updates and peripheral readiness during routine equipment checks.',
          ],
          ms: [
            'Menyelesaikan isu perkakasan, akses akaun, dan pemasangan perisian mengikut senarai semak berlangkah.',
            'Mendokumentasikan langkah penyelesaian masalah dengan jelas untuk rujukan pengguna.',
            'Menyemak kemas kini komputer dan kelengkapan pejabat secara berkala supaya sistem kekal stabil.',
          ],
        },
        summary: {
          zh: '条理清晰、耐心细致的 IT 支持助理求职者，擅长按流程排查设备与软件问题，并撰写清楚易懂的故障处理记录。',
          en: 'Systematic IT Support Assistant skilled in step-by-step hardware/software troubleshooting, calm user support, and clear ticket documentation.',
          ms: 'Pembantu Sokongan IT yang teratur dan teliti dalam penyelesaian masalah perkakasan serta perisian secara berlangkah dan dokumentasi tiket yang jelas.',
        },
        placeholders: {
          expTitle: 'e.g., IT Lab Support Assistant',
          expOrg: 'e.g., University Computer Lab (Part-Time)',
          expRaw: 'e.g., Helped students fix Wi-Fi and printer errors and logged equipment checks.',
          expBullets: 'One bullet per line, e.g.:\nResolved routine workstation and printer issues using step-by-step support checklists.',
          education: 'e.g., Diploma in Information Technology · 2023 - 2025',
          certifications: 'e.g., CompTIA A+, Google IT Support Certificate',
          projects: 'e.g., Created a 1-page Lab Printer Setup Guide for new students.',
          achievements: 'e.g., Maintained zero missing lab hardware items across 2 semesters.',
          portfolio: 'linkedin.com/in/your-name',
          summary: 'e.g., Calm and methodical IT Support Assistant experienced in troubleshooting hardware, accounts, and software guides.',
        },
      },
      {
        id: 'qa_automation',
        label: { zh: 'QA 测试与自动化工程师', en: 'QA & Test Automation', ms: 'Jurutera QA & Automasi Ujian' },
        coreSkills: ['Test Case Design', 'Bug Reporting', 'Regression Testing', 'Python', 'SQL', 'API Testing'],
        toolSkills: ['Playwright', 'Pytest', 'Postman', 'GitHub Actions', 'Jira', 'Git'],
        bullets: {
          zh: [
            '设计并执行结构化测试用例，覆盖边界输入与异常状态。',
            '复现并记录软件缺陷，提供清晰步骤与截图协助开发排查。',
            '将自动化测试集成到代码提交流程中，减少重复问题。',
          ],
          en: [
            'Created and executed structured test cases covering boundary inputs and error states.',
            'Isolated and documented reproducible bugs with clear steps and screenshots for developers.',
            'Maintained automated regression checks to catch issues before release.',
          ],
          ms: [
            'Membina dan menjalankan kes ujian berstruktur merangkumi input sempadan dan keadaan ralat.',
            'Merekodkan pepijat yang boleh diulang dengan langkah dan tangkapan skrin yang jelas.',
            'Menyelenggara semakan regresi automatik bagi mengesan isu sebelum pelancaran.',
          ],
        },
        summary: {
          zh: '对细节与边界条件敏感的 QA 测试求职者，擅长编写清晰可复现的测试步骤与缺陷报告。',
          en: 'Methodical QA & Test Automation candidate skilled in edge-case detection, structured test suites, and clear bug documentation.',
          ms: 'Calon QA & Automasi Ujian yang teliti dalam pengesanan kes sempadan, suite ujian teratur, dan dokumentasi pepijat yang jelas.',
        },
        placeholders: {
          expTitle: 'e.g., QA Tester · Student Portal Project',
          expOrg: 'e.g., Independent Project / QA Internship',
          expRaw: 'e.g., Tested login forms, found 12 bugs, and wrote Playwright checks.',
          expBullets: 'One bullet per line, e.g.:\nDocumented reproducible bug reports and automated core regression checks.',
          education: 'e.g., B.S. in Software Engineering · 2022 - 2026',
          certifications: 'e.g., ISTQB Foundation Level',
          projects: 'e.g., Automated E-Commerce Checkout Test Suite using Playwright.',
          achievements: 'e.g., Caught 100% of blocker bugs prior to student demo day.',
          portfolio: 'github.com/your-username',
          summary: 'e.g., Detail-oriented QA tester experienced in structured test cases, bug tracking, and automated regression checks.',
        },
      },
      {
        id: 'data_analyst',
        label: { zh: '数据分析师', en: 'Data Analyst', ms: 'Penganalisis Data' },
        coreSkills: ['SQL', 'Data Cleaning', 'Spreadsheet Modeling', 'Data Validation', 'Python', 'Reporting'],
        toolSkills: ['Microsoft Excel', 'PostgreSQL', 'Pandas', 'Power BI', 'Tableau', 'Google Sheets'],
        bullets: {
          zh: [
            '清理并核对电子表格与数据库中的重复或缺失记录，保障统计准确性。',
            '使用 SQL 与图表工具制作清晰周报，帮助团队快速查看关键趋势。',
          ],
          en: [
            'Cleaned and validated datasets in SQL and Excel to fix missing or duplicate entries.',
            'Prepared clear weekly summary charts highlighting key trends and errors.',
          ],
          ms: [
            'Membersih dan mengesahkan set data dalam SQL dan Excel untuk membetulkan rekod pendua atau hilang.',
            'Menyediakan carta ringkasan mingguan yang jelas untuk menunjukkan trend utama.',
          ],
        },
        summary: {
          zh: '擅长发现数据规律与核对细节的数据分析求职者，熟悉 SQL、Excel 与清晰报表制作。',
          en: 'Analytical Data Analyst skilled in SQL, Excel data cleaning, and building clear visual reports with high accuracy.',
          ms: 'Penganalisis Data yang teliti dan mahir dalam SQL, pembersihan data Excel, serta laporan visual yang tepat.',
        },
        placeholders: {
          expTitle: 'e.g., Data Cleaning & Reporting Project',
          expOrg: 'e.g., University Coursework / Operations Intern',
          expRaw: 'e.g., Checked 5,000 rows in Excel and SQL and made weekly summary charts.',
          expBullets: 'One bullet per line, e.g.:\nValidated spreadsheet and SQL records to eliminate duplicate entries before weekly reporting.',
          education: 'e.g., B.S. in Data Science / Statistics · 2022 - 2026',
          certifications: 'e.g., Google Data Analytics Certificate',
          projects: 'e.g., Retail Sales Trend Dashboard built in Excel and Power BI.',
          achievements: 'e.g., Reduced manual weekly report preparation steps by half.',
          portfolio: 'github.com/your-username',
          summary: 'e.g., Accuracy-focused Data Analyst skilled in SQL, spreadsheet validation, and clear reporting.',
        },
      },
    ],
  },
  {
    id: 'retail',
    label: { zh: '零售与门店 (Retail)', en: 'Retail', ms: 'Runcit (Retail)' },
    projectsRelevantByDefault: false,
    jobs: [
      {
        id: 'sales_assistant',
        label: { zh: '销售助理', en: 'Sales Assistant', ms: 'Pembantu Jualan' },
        coreSkills: [
          'Customer Interaction',
          'Product Knowledge',
          'Cashiering & Payments',
          'Stock Replenishment',
          'Shelf Organization',
          'Active Listening',
          'Teamwork',
        ],
        toolSkills: ['POS System', 'Barcode Scanner', 'Card / QR Terminal', 'Inventory Checklist', 'Price Tagging'],
        bullets: {
          zh: [
            '礼貌接待进店顾客，协助寻找所需商品并清晰介绍产品特点。',
            '准确使用 POS 收银系统完成现金、银行卡及电子钱包结账与找零。',
            '定期补货、整理货架并核对价签，保持门店整洁有序。',
            '与同事配合完成每日开店准备与闭店盘点清点工作。',
          ],
          en: [
            'Greeted customers politely, answered product questions clearly, and helped locate items in-store.',
            'Processed cash, card, and e-wallet payments accurately using the POS register.',
            'Restocked shelves, checked price tags, and kept display aisles neat throughout each shift.',
            'Collaborated with teammates during opening setup and closing stock counts.',
          ],
          ms: [
            'Menyambut pelanggan dengan sopan, menjawab soalan produk, dan membantu mencari barangan.',
            'Memproses pembayaran tunai, kad, dan e-dompet dengan tepat menggunakan sistem POS.',
            'Menambah stok rak, menyemak tanda harga, dan memastikan ruang kedai sentiasa kemas.',
            'Bekerjasama dengan rakan sekerja semasa persediaan pembukaan dan kiraan stok tutup kedai.',
          ],
        },
        summary: {
          zh: '认真负责、注重细节的销售助理求职者，具备良好的收银准确度、货架整理能力与清晰礼貌的顾客服务态度。',
          en: 'Reliable and detail-oriented Sales Assistant with strong accuracy in POS checkout, stock organization, and polite, helpful customer service.',
          ms: 'Pembantu Jualan yang boleh diharap dan teliti dalam pengendalian kaunter POS, susunan stok, serta layanan pelanggan yang sopan.',
        },
        placeholders: {
          expTitle: 'e.g., Retail Sales Assistant',
          expOrg: 'e.g., City Bookshop / Campus Mini-Mart (Part-Time)',
          expRaw: 'e.g., Worked weekend shifts, helped customers find books, arranged shelves, and used POS cashier.',
          expBullets: 'One bullet per line, e.g.:\nAssisted shoppers in finding items and kept shelves stocked and neatly labeled.',
          education: 'e.g., SPM / Diploma in Business Studies · 2021 - 2024',
          certifications: 'e.g., Customer Service Basics Workshop',
          projects: 'e.g., Helped reorganize seasonal display shelves for faster restocking.',
          achievements: 'e.g., Recognized for accurate cash drawer balancing across weekend shifts.',
          portfolio: 'Optional website or portfolio link',
          summary: 'e.g., Dependable Sales Assistant experienced in helping shoppers politely, operating POS registers, and keeping displays tidy.',
        },
      },
      {
        id: 'store_assistant',
        label: { zh: '门店店务与理货助理', en: 'Store Assistant', ms: 'Pembantu Kedai' },
        coreSkills: [
          'Stock Replenishment',
          'Receiving Deliveries',
          'Expiry & Quality Checks',
          'Store Cleanliness',
          'Customer Assistance',
          'Safety Compliance',
        ],
        toolSkills: ['Hand Pallet / Trolley', 'Inventory Sheet', 'Barcode Labeling', 'POS Support', 'Stockroom Filing'],
        bullets: {
          zh: [
            '按清单验收来货并核对数量，及时将商品整齐归位或补上货架。',
            '定期检查商品保质期与外包装完整性，遵守先进先出原则。',
            '保持过道、收银台与仓库整洁安全，耐心指引顾客找到所需货区。',
          ],
          en: [
            'Checked incoming deliveries against packing lists and stored stock neatly in designated areas.',
            'Performed daily expiry-date and packaging quality checks following first-in, first-out rules.',
            'Kept aisles and storage rooms clear and safe while guiding shoppers politely.',
          ],
          ms: [
            'Menyemak penghantaran masuk berpandukan senarai stok dan menyusun barangan di ruang simpanan.',
            'Menjalankan semakan tarikh luput dan keadaan bungkusan mengikut aturan FIFO.',
            'Memastikan laluan kedai dan stor kemas serta membantu pelanggan dengan mesra.',
          ],
        },
        summary: {
          zh: '踏实守时、擅长整理归类的门店助理求职者，注重来货核对准确度与卖场环境整洁安全。',
          en: 'Organized and dependable Store Assistant experienced in stock replenishment, delivery checks, and maintaining clean, safe store aisles.',
          ms: 'Pembantu Kedai yang teratur dan menepati masa, berpengalaman dalam penambahan stok, semakan penghantaran, dan kebersihan kedai.',
        },
        placeholders: {
          expTitle: 'e.g., Store & Inventory Assistant',
          expOrg: 'e.g., FreshMart Grocer / Retail Outlet',
          expRaw: 'e.g., Unpacked deliveries, checked expiry dates, and kept aisles neat.',
          expBullets: 'One bullet per line, e.g.:\nUnpacked and labeled incoming stock while checking item quantities against delivery notes.',
          education: 'e.g., SPM / Certificate in Retail Operations · 2023',
          certifications: 'e.g., Workplace Safety & Manual Handling Certificate',
          projects: 'Optional activity or store improvement example',
          achievements: 'e.g., Completed weekly stockroom audit with zero misplaced items.',
          portfolio: 'Optional link',
          summary: 'e.g., Organized Store Assistant focused on accurate stock handling, tidy shelves, and polite customer support.',
        },
      },
    ],
  },
  {
    id: 'food_beverage',
    label: { zh: '餐饮服务 (Food & Beverage)', en: 'Food & Beverage', ms: 'Makanan & Minuman (F&B)' },
    projectsRelevantByDefault: false,
    jobs: [
      {
        id: 'barista',
        label: { zh: '咖啡师 (Barista)', en: 'Barista', ms: 'Barista' },
        coreSkills: [
          'Espresso & Drink Preparation',
          'Order Accuracy',
          'Food Safety & Hygiene',
          'Customer Service',
          'Equipment Cleaning',
          'Stock Prep',
          'Calm Rush Handling',
        ],
        toolSkills: ['Espresso Machine', 'Coffee Grinder', 'POS Register', 'Milk Steamer', 'Order Ticket Screen'],
        bullets: {
          zh: [
            '严格按标准配方与客制要求（如少冰、换奶类）准确制作咖啡与饮品。',
            '礼貌确认顾客点单并及时提示饮品温度与取餐号，减少点单差错。',
            '定时清洁咖啡机、蒸汽棒与操作台，遵守食品安全与卫生规范。',
            '提前补充咖啡豆、杯盖与配料，支持高峰时段有序出杯。',
          ],
          en: [
            'Prepared espresso and specialty drinks following standard recipes and custom milk/ice requests accurately.',
            'Greeted guests politely, confirmed order details clearly, and operated the POS register smoothly.',
            'Cleaned espresso machines, steam wands, and prep counters consistently to meet hygiene standards.',
            'Restocked cups, beans, and syrups ahead of busy rush hours to support steady teamwork.',
          ],
          ms: [
            'Menyediakan minuman espresso dan kopi mengikut resipi piawai serta permintaan khas pelanggan dengan tepat.',
            'Menyambut pelanggan dengan sopan, mengesahkan pesanan, dan mengendalikan kaunter POS dengan lancar.',
            'Membersihkan mesin espresso, pengukus susu, dan kaunter mengikut piawaian kebersihan makanan.',
            'Menambah stok cawan, biji kopi, dan bahan sebelum waktu puncak untuk melancarkan kerja berpasukan.',
          ],
        },
        summary: {
          zh: '严谨细心、注重配方标准与卫生规范的咖啡师求职者，习惯按步骤稳定出杯并与同事冷静应对客流高峰。',
          en: 'Detail-focused Barista committed to accurate drink recipes, consistent hygiene standards, and calm, polite service during busy café shifts.',
          ms: 'Barista yang teliti terhadap sukatan resipi, kebersihan penyediaan makanan, serta layanan pelanggan yang tenang dan sopan.',
        },
        placeholders: {
          expTitle: 'e.g., Junior Barista / Café Crew',
          expOrg: 'e.g., Campus Coffee Bar (Part-Time)',
          expRaw: 'e.g., Made lattes and iced drinks, cleaned the coffee machine, and took orders at POS.',
          expBullets: 'One bullet per line, e.g.:\nPrepared custom hot and iced beverages accurately while maintaining a clean bar station.',
          education: 'e.g., SPM / Certificate in Hospitality & Culinary · 2023',
          certifications: 'e.g., Food Handler Training Certificate (KMM), Typhoid Vaccination',
          projects: 'Optional café menu prep or school event booth',
          achievements: 'e.g., Consistently praised by shift lead for spotless closing bar cleanup.',
          portfolio: 'Optional link',
          summary: 'e.g., Careful and reliable Barista trained in recipe accuracy, POS order taking, and food hygiene standards.',
        },
      },
      {
        id: 'service_crew',
        label: { zh: '餐厅服务员 (Service Crew)', en: 'Service Crew', ms: 'Kru Perkhidmatan' },
        coreSkills: [
          'Order Taking & Serving',
          'Table Turnover & Cleaning',
          'Food Safety & Hygiene',
          'Polite Guest Help',
          'Peak-Hour Teamwork',
        ],
        toolSkills: ['POS Order Tablet', 'Tray Service', 'Sanitizing Supplies', 'Kitchen Pass Coordination'],
        bullets: {
          zh: [
            '礼貌引导顾客入座、核对菜单点单并按桌号准确上餐。',
            '及时清理与消毒桌面和餐具，保持用餐区域干净整洁。',
            '与厨房和收银台顺畅配合，保障高峰期出餐顺序不出错。',
          ],
          en: [
            'Welcomed guests, confirmed food and allergy requests clearly, and served dishes accurately.',
            'Cleared and sanitized tables promptly to keep dining areas clean and ready.',
            'Coordinated smoothly with kitchen and cashier staff during busy meal rushes.',
          ],
          ms: [
            'Menyambut tetamu, mengesahkan pesanan serta permintaan alahan, dan menghidang makanan dengan tepat.',
            'Membersih dan mensanitasi meja dengan cepat supaya ruang makan sentiasa bersih.',
            'Berhubung baik dengan pasukan dapur dan juruwang semasa waktu makan sibuk.',
          ],
        },
        summary: {
          zh: '踏实守信、注重卫生与准确度的餐饮服务员求职者，能够按流程配合前厅与后厨完成日常服务。',
          en: 'Dependable Service Crew member dedicated to accurate order delivery, clean dining spaces, and supportive front-of-house teamwork.',
          ms: 'Kru Perkhidmatan yang boleh dipercayai, mementingkan ketepatan pesanan, kebersihan ruang makan, dan kerjasama berpasukan.',
        },
        placeholders: {
          expTitle: 'e.g., Restaurant Service Crew',
          expOrg: 'e.g., Family Dining Kitchen (Part-Time)',
          expRaw: 'e.g., Took orders on tablet, served meals, and wiped tables.',
          expBullets: 'One bullet per line, e.g.:\nDelivered orders to the correct tables and kept dining stations sanitized.',
          education: 'e.g., SPM / Vocational Culinary Certificate · 2023',
          certifications: 'e.g., Food Handler Training Certificate',
          projects: 'Optional school canteen or charity food event help',
          achievements: 'e.g., Perfect attendance across 4 months of weekend shifts.',
          portfolio: 'Optional link',
          summary: 'e.g., Attentive Service Crew candidate experienced in order accuracy, table hygiene, and team coordination.',
        },
      },
    ],
  },
  {
    id: 'administration',
    label: { zh: '行政与文职 (Administration)', en: 'Administration', ms: 'Pentadbiran (Administration)' },
    projectsRelevantByDefault: false,
    jobs: [
      {
        id: 'admin_assistant',
        label: { zh: '行政助理', en: 'Admin Assistant', ms: 'Pembantu Tadbir' },
        coreSkills: [
          'Document Filing & Indexing',
          'Data Entry Accuracy',
          'Calendar & Meeting Scheduling',
          'Written Email Communication',
          'Office Supply Tracking',
          'Attention to Detail',
          'Confidentiality',
        ],
        toolSkills: ['Microsoft Excel', 'Microsoft Word', 'Google Workspace', 'PDF Tools', 'Printer / Scanner', 'Outlook / Gmail'],
        bullets: {
          zh: [
            '分类整理纸质与电子档案并建立清晰命名规则，方便团队快速检索。',
            '使用 Excel 与 Word 核对表格数据、制作日常文档与会议记录。',
            '协助安排日程预约、收发邮件并及时提醒重要截止日期。',
            '定期盘点办公用品并在库存不足前提交补充申请。',
          ],
          en: [
            'Organized digital folders and physical files with clear naming rules for fast retrieval.',
            'Prepared clean Word documents and checked Excel spreadsheets for accuracy and formatting.',
            'Coordinated meeting schedules, handled routine office emails, and tracked key deadlines.',
            'Monitored office stationery inventory and submitted timely restock requests.',
          ],
          ms: [
            'Menyusun fail digital dan fizikal menggunakan aturan penamaan yang kemas supaya mudah dicari.',
            'Menyediakan dokumen Word yang teratur dan menyemak ketepatan hamparan Excel.',
            'Menyelaras jadual mesyuarat, mengurus e-mel pejabat harian, dan memantau tarikh akhir penting.',
            'Memantau stok alat tulis pejabat dan menghantar permohonan tambah stok tepat pada masanya.',
          ],
        },
        summary: {
          zh: '细心有条理的行政助理求职者，擅长文档归档、Excel 数据核对、日程安排与清晰的书面邮件沟通，注重流程准确与守时。',
          en: 'Well-organized and detail-oriented Admin Assistant proficient in Microsoft Excel, document filing, calendar scheduling, and clear written office communication.',
          ms: 'Pembantu Tadbir yang kemas dan teliti serta mahir dalam Microsoft Excel, pengurusan fail, penjadualan kalendar, dan komunikasi e-mel bertulis.',
        },
        placeholders: {
          expTitle: 'e.g., Office Administration Intern',
          expOrg: 'e.g., Community Center / College Admin Office',
          expRaw: 'e.g., Scanned forms, updated attendance Excel sheets, and replied to routine student emails.',
          expBullets: 'One bullet per line, e.g.:\nUpdated attendance spreadsheets and organized scanned student forms into dated folders.',
          education: 'e.g., Diploma in Business Administration · 2023 - 2025',
          certifications: 'e.g., Microsoft Office Specialist (Word / Excel)',
          projects: 'e.g., Created an alphabetical filing index for 200+ office records.',
          achievements: 'e.g., Zero formatting errors across monthly departmental reports.',
          portfolio: 'Optional LinkedIn profile link',
          summary: 'e.g., Methodical Admin Assistant skilled in spreadsheets, document organization, scheduling, and reliable office support.',
        },
      },
      {
        id: 'data_entry_clerk',
        label: { zh: '数据录入员', en: 'Data Entry Clerk', ms: 'Kerani Kemasukan Data' },
        coreSkills: [
          'Accurate Typing',
          'Spreadsheet Verification',
          'Form Auditing',
          'Record Indexing',
          'Data Confidentiality',
          'Time Management',
        ],
        toolSkills: ['Microsoft Excel', 'Google Sheets', 'PDF Forms', 'Database Entry Forms', 'Typing / Ten-Key'],
        bullets: {
          zh: [
            '按标准格式将纸质表单或扫描件准确录入电子表格与内部系统。',
            '核对重复项、错别字与格式差异，确保每一批录入数据零差错。',
            '严格遵守信息保密规则，按时完成每日记录汇总工作。',
          ],
          en: [
            'Entered paper forms and scanned records accurately into Excel spreadsheets and internal databases.',
            'Reviewed entries for spelling, formatting, and duplicate records prior to submission.',
            'Protected sensitive information while meeting daily record-processing deadlines.',
          ],
          ms: [
            'Memasukkan borang kertas dan rekod imbasan ke dalam hamparan Excel serta pangkalan data dengan tepat.',
            'Menyemak ejaan, format, dan rekod pendua sebelum penghantaran akhir.',
            'Menjaga kerahsiaan maklumat sambil memenuhi sasaran pemprosesan rekod harian.',
          ],
        },
        summary: {
          zh: '专注细致、准确率高的数据录入员求职者，擅长长时间高效核对表格信息并严守数据隐私规范。',
          en: 'Accuracy-driven Data Entry Clerk experienced in spreadsheet entry, cross-checking records for errors, and handling confidential documents responsibly.',
          ms: 'Kerani Kemasukan Data yang fokus dan tepat dalam pengisian hamparan, semakan kesilapan rekod, serta penjagaan maklumat sulit.',
        },
        placeholders: {
          expTitle: 'e.g., Data Entry Assistant',
          expOrg: 'e.g., Clinic Record Digitization Project',
          expRaw: 'e.g., Typed 300 customer registration forms into Excel and checked phone numbers.',
          expBullets: 'One bullet per line, e.g.:\nTransferred handwritten registration forms into clean Excel logs and verified missing fields.',
          education: 'e.g., SPM / Certificate in Office Administration · 2023',
          certifications: 'e.g., Touch Typing / Excel Data Processing Certificate',
          projects: 'Optional spreadsheet cleanup exercise',
          achievements: 'e.g., Achieved 99%+ verification accuracy during seasonal form intake.',
          portfolio: 'Optional link',
          summary: 'e.g., Careful and reliable Data Entry Clerk with strong attention to detail, fast accurate typing, and spreadsheet skills.',
        },
      },
    ],
  },
  {
    id: 'hospitality',
    label: { zh: '酒店与接待 (Hospitality)', en: 'Hospitality', ms: 'Hospitaliti' },
    projectsRelevantByDefault: false,
    jobs: [
      {
        id: 'hotel_receptionist',
        label: { zh: '酒店前台接待员', en: 'Hotel Receptionist', ms: 'Penyambut Tetamu Hotel' },
        coreSkills: [
          'Check-In & Check-Out',
          'Booking Verification',
          'Guest Inquiries',
          'Calm Issue Resolution',
          'Housekeeping Coordination',
          'Polite Etiquette',
        ],
        toolSkills: ['Hotel Booking / PMS Software', 'Keycard Encoder', 'POS Terminal', 'Email & Phone Desk'],
        bullets: {
          zh: [
            '按规范流程核对身份证件与预订信息，高效完成住客入住与退房办理。',
            '耐心解答住客关于房型、早餐时间与周边交通的询问。',
            '及时将房间需求或维修事项记录并转交客房与工程团队跟进。',
          ],
          en: [
            'Completed guest check-ins and check-outs smoothly by verifying bookings, IDs, and room keys.',
            'Answered guest inquiries politely regarding hotel facilities, directions, and schedules.',
            'Logged room requests cleanly and coordinated updates with housekeeping staff.',
          ],
          ms: [
            'Mengurus daftar masuk dan keluar tetamu dengan lancar melalui semakan tempahan, pengenalan, dan kad bilik.',
            'Menjawab pertanyaan tetamu secara sopan berkaitan kemudahan hotel dan jadual.',
            'Merekod permintaan bilik dengan jelas dan menyelaras bersama pasukan pengemasan.',
          ],
        },
        summary: {
          zh: '礼貌沉稳、注重流程规范的酒店前台求职者，擅长准确核对预订记录、接待住客并协调跨部门房务支持。',
          en: 'Courteous and organized Hotel Receptionist skilled in accurate check-in/check-out handling, clear guest communication, and front-desk coordination.',
          ms: 'Penyambut Tetamu Hotel yang sopan dan teratur dalam urusan daftar masuk/keluar, komunikasi tetamu yang jelas, serta penyelarasan meja hadapan.',
        },
        placeholders: {
          expTitle: 'e.g., Front Desk Intern / Reception Assistant',
          expOrg: 'e.g., Heritage Inn Hotel',
          expRaw: 'e.g., Checked guest reservations, encoded room keycards, and answered phone calls.',
          expBullets: 'One bullet per line, e.g.:\nVerified reservation details at check-in and updated room readiness notes with housekeeping.',
          education: 'e.g., Diploma in Hotel Management · 2022 - 2025',
          certifications: 'e.g., Front Office & Guest Service Certificate',
          projects: 'Optional hospitality practicum or event registration desk',
          achievements: 'e.g., Praised by guests for clear written local directions guide.',
          portfolio: 'Optional link',
          summary: 'e.g., Polite and structured Hotel Receptionist experienced in reservation checks, guest help, and housekeeping coordination.',
        },
      },
      {
        id: 'hotel_assistant',
        label: { zh: '酒店运营助理', en: 'Hotel Assistant', ms: 'Pembantu Hotel' },
        coreSkills: ['Guest Assistance', 'Room Readiness Checks', 'Linen & Supply Prep', 'Safety & Cleanliness', 'Teamwork'],
        toolSkills: ['Housekeeping Checklist', 'Walkie-Talkie / Logbook', 'Luggage Trolley', 'Inventory Sheet'],
        bullets: {
          zh: [
            '协助搬运行李、指引设施位置并核查客房物品配备是否齐全。',
            '按检查清单协助保持大堂与走廊整洁，及时反馈异常情况。',
          ],
          en: [
            'Assisted guests with luggage and directions while checking room amenities against checklists.',
            'Kept lobby and guest corridors tidy and reported maintenance needs promptly.',
          ],
          ms: [
            'Membantu tetamu dengan bagasi dan arah sambil menyemak kelengkapan bilik mengikut senarai semak.',
            'Memastikan ruang lobi serta koridor kemas dan melaporkan keperluan pembaikan dengan segera.',
          ],
        },
        summary: {
          zh: '注重细节与准时守信的酒店运营助理求职者，擅长按清单核查客房与公共区域细节，提供安静得体的住客协助。',
          en: 'Dependable Hotel Assistant focused on checklist accuracy, tidy guest spaces, and polite, reliable daily support.',
          ms: 'Pembantu Hotel yang teliti dalam semakan senarai kelengkapan, kebersihan ruang tetamu, dan layanan harian yang sopan.',
        },
        placeholders: {
          expTitle: 'e.g., Hotel Operations Assistant',
          expOrg: 'e.g., City Stay Suites',
          expRaw: 'e.g., Checked room supplies, helped guests with bags, and kept hallways clean.',
          expBullets: 'One bullet per line, e.g.:\nCompleted pre-arrival room amenity checks using standardized checklists.',
          education: 'e.g., Certificate in Hospitality Services · 2023',
          certifications: 'e.g., Housekeeping & Safety Training',
          projects: 'Optional event setup help',
          achievements: 'e.g., Passed 100% of supervisor room-readiness spot checks.',
          portfolio: 'Optional link',
          summary: 'e.g., Organized Hotel Assistant dedicated to accurate room checks and calm guest assistance.',
        },
      },
    ],
  },
  {
    id: 'customer_service',
    label: { zh: '客户服务 (Customer Service)', en: 'Customer Service', ms: 'Khidmat Pelanggan' },
    projectsRelevantByDefault: false,
    jobs: [
      {
        id: 'customer_service_rep',
        label: { zh: '客户服务专员', en: 'Customer Service Representative', ms: 'Wakil Khidmat Pelanggan' },
        coreSkills: [
          'Written Chat & Email Support',
          'Active Listening',
          'Step-by-Step Troubleshooting',
          'Ticket Logging',
          'Calm De-escalation',
          'Policy Following',
        ],
        toolSkills: ['Helpdesk Ticketing', 'CRM Lookup', 'Live Chat / Email', 'FAQ Knowledge Base', 'Spreadsheets'],
        bullets: {
          zh: [
            '通过在线聊天、邮件或电话礼貌回应客户咨询，使用清晰分步说明解决问题。',
            '完整记录客户问题编号、处理进展与回复内容，确保后续跟进准确。',
            '面对情绪焦急的客户保持冷静礼貌，按标准政策协调退换或转交主管。',
          ],
          en: [
            'Responded politely to customer inquiries via live chat, email, and phone using clear step-by-step instructions.',
            'Logged issue summaries, order numbers, and follow-up actions accurately in helpdesk tickets.',
            'Maintained a calm, respectful tone during complaints and followed policy for escalation.',
          ],
          ms: [
            'Menjawab pertanyaan pelanggan melalui sembang, e-mel, dan telefon menggunakan langkah penerangan yang jelas.',
            'Merekod ringkasan isu, nombor pesanan, dan tindakan susulan dengan tepat dalam sistem tiket.',
            'Kekal tenang dan sopan semasa mengendalikan aduan serta mematuhi polisi eskalasi.',
          ],
        },
        summary: {
          zh: '耐心清晰、善于文字与流程支持的客户服务求职者，擅长用直白友好的表达帮助客户分步解决问题并准确记录工单。',
          en: 'Patient and clear Customer Service Representative skilled in written chat/email support, step-by-step issue resolution, and accurate ticket logging.',
          ms: 'Wakil Khidmat Pelanggan yang sabar dan jelas dalam sokongan e-mel/sembang, penyelesaian isu berlangkah, dan catatan tiket yang tepat.',
        },
        placeholders: {
          expTitle: 'e.g., Customer Support Assistant',
          expOrg: 'e.g., Online Store Support Team (Part-Time)',
          expRaw: 'e.g., Replied to order tracking emails, updated refund sheets, and checked FAQ answers.',
          expBullets: 'One bullet per line, e.g.:\nAnswered order-status and return questions via email with clear, polite templates.',
          education: 'e.g., Diploma in Communication / Business · 2022 - 2024',
          certifications: 'e.g., Customer Experience Fundamentals',
          projects: 'e.g., Wrote 10 clear FAQ reply templates for delivery delays.',
          achievements: 'e.g., Resolved routine chat tickets accurately with positive customer ratings.',
          portfolio: 'Optional link',
          summary: 'e.g., Calm, empathetic Customer Service candidate focused on clear explanations, accurate ticketing, and dependable follow-through.',
        },
      },
    ],
  },
  {
    id: 'marketing',
    label: { zh: '市场营销 (Marketing)', en: 'Marketing', ms: 'Pemasaran (Marketing)' },
    projectsRelevantByDefault: true,
    jobs: [
      {
        id: 'digital_marketing_assistant',
        label: { zh: '数字营销助理', en: 'Digital Marketing Assistant', ms: 'Pembantu Pemasaran Digital' },
        coreSkills: [
          'Social Media Scheduling',
          'Clear Copywriting',
          'Content Calendar Planning',
          'Basic Campaign Metrics',
          'Visual Layout Review',
          'Proofreading',
        ],
        toolSkills: ['Canva', 'Meta Business Suite', 'Google Analytics', 'Google Sheets', 'Mailchimp'],
        bullets: {
          zh: [
            '按内容排期表准时发布图文帖文，仔细核对文字拼写、标签与链接无误。',
            '使用 Canva 制作版式统一的活动海报与社交媒体封面。',
            '每周整理帖文浏览量与点击数据表格，协助团队了解受众偏好。',
          ],
          en: [
            'Scheduled social media posts on time using content calendars and proofread captions and links.',
            'Designed clean promotional posters and social graphics using Canva templates.',
            'Compiled weekly post reach and click metrics into clear summary spreadsheets.',
          ],
          ms: [
            'Menjadualkan hantaran media sosial mengikut kalendar kandungan serta menyemak ejaan dan pautan.',
            'Mereka bentuk poster promosi dan grafik media sosial yang kemas menggunakan Canva.',
            'Mengumpul data capaian dan klik mingguan ke dalam hamparan ringkasan yang jelas.',
          ],
        },
        summary: {
          zh: '注重排版一致性与文字细节的数字营销助理求职者，熟悉内容排期、Canva 设计及基础推广数据汇总。',
          en: 'Organized Digital Marketing Assistant skilled in content calendar scheduling, proofreading, Canva design, and weekly campaign metrics reporting.',
          ms: 'Pembantu Pemasaran Digital yang teliti dalam penjadualan kandungan, semakan teks, rekaan Canva, serta laporan metrik mingguan.',
        },
        placeholders: {
          expTitle: 'e.g., Social Media & Marketing Assistant',
          expOrg: 'e.g., University Club / Local Bakery Page',
          expRaw: 'e.g., Designed 12 Canva posts, scheduled Instagram updates, and checked post views.',
          expBullets: 'One bullet per line, e.g.:\nCreated Canva graphics and scheduled weekly posts on a shared content calendar.',
          education: 'e.g., Diploma / B.A. in Marketing · 2022 - 2025',
          certifications: 'e.g., Google Digital Garage, HubSpot Content Marketing',
          projects: 'e.g., Student Club Event Campaign — Created poster set and weekly schedule.',
          achievements: 'e.g., Kept social posting schedule 100% on-time across semester events.',
          portfolio: 'canva.com / portfolio link',
          summary: 'e.g., Detail-minded Digital Marketing Assistant skilled in content scheduling, clean visual layouts, and simple campaign tracking.',
        },
      },
    ],
  },
  {
    id: 'healthcare',
    label: { zh: '医疗与健康支持 (Healthcare)', en: 'Healthcare', ms: 'Kesihatan (Healthcare)' },
    projectsRelevantByDefault: false,
    jobs: [
      {
        id: 'clinic_assistant',
        label: { zh: '诊所助理', en: 'Clinic Assistant', ms: 'Pembantu Klinik' },
        coreSkills: [
          'Patient Registration',
          'Appointment Scheduling',
          'Record Filing & Privacy',
          'Clinic Hygiene',
          'Supply Inventory',
          'Calm Communication',
        ],
        toolSkills: ['Clinic Management System', 'Appointment Calendar', 'Medical File Folders', 'Sanitizing Protocol'],
        bullets: {
          zh: [
            '礼貌协助病患登记资料并核对预约时段，耐心引导候诊流程。',
            '严格遵守医疗隐私规范整理病历档案，确保资料无错漏。',
            '定时协助补充诊所耗材并保持接待区及器材表面洁净有序。',
          ],
          en: [
            'Registered patients politely, verified appointment times, and explained waiting procedures clearly.',
            'Filed patient records accurately while maintaining strict confidentiality rules.',
            'Checked clinic supplies and maintained tidy, sanitized reception and prep spaces.',
          ],
          ms: [
            'Mendaftar pesakit dengan sopan, menyemak waktu janji temu, dan menerangkan giliran dengan jelas.',
            'Menyusun rekod pesakit dengan tepat sambil menjaga kerahsiaan maklumat.',
            'Menyemak stok bekalan klinik serta memastikan kaunter pendaftaran kemas dan bersih.',
          ],
        },
        summary: {
          zh: '温和细心、高度重视隐私与准确度的诊所助理求职者，擅长病患登记接待、预约管理及诊所日常行政支持。',
          en: 'Careful and compassionate Clinic Assistant dedicated to accurate patient registration, appointment scheduling, record confidentiality, and tidy clinic support.',
          ms: 'Pembantu Klinik yang teliti dan penyayang dalam pendaftaran pesakit, penjadualan janji temu, kerahsiaan rekod, dan kebersihan klinik.',
        },
        placeholders: {
          expTitle: 'e.g., Clinic Reception & Admin Assistant',
          expOrg: 'e.g., Community Health Clinic (Intern / Volunteer)',
          expRaw: 'e.g., Registered visitors, checked appointment lists, and arranged patient files alphabetically.',
          expBullets: 'One bullet per line, e.g.:\nChecked daily appointment schedules and filed registration records accurately.',
          education: 'e.g., Diploma in Healthcare Management / Nursing Aid · 2023',
          certifications: 'e.g., First Aid & CPR Certificate',
          projects: 'Optional health awareness event volunteering',
          achievements: 'e.g., Kept appointment intake sheets accurate during busy morning sessions.',
          portfolio: 'Optional link',
          summary: 'e.g., Dependable Clinic Assistant skilled in polite patient intake, confidential record filing, and appointment scheduling.',
        },
      },
      {
        id: 'pharmacy_assistant',
        label: { zh: '药房助理', en: 'Pharmacy Assistant', ms: 'Pembantu Farmasi' },
        coreSkills: ['Stock & Expiry Checks', 'Label Verification', 'Customer Guidance', 'Shelf Organization', 'POS Checkout'],
        toolSkills: ['Pharmacy Inventory System', 'POS Register', 'FIFO Stock Sheet', 'Barcode Scanner'],
        bullets: {
          zh: [
            '按规范核对货架药品与保健品标签及有效期，严格执行先进先出。',
            '礼貌引导顾客至对应非处方货架，并在需要专业建议时及时转交药剂师。',
          ],
          en: [
            'Verified product labels and expiry dates regularly following strict stock-rotation rules.',
            'Guided customers to over-the-counter items politely and referred medical questions to the pharmacist.',
          ],
          ms: [
            'Menyemak label produk dan tarikh luput secara berkala mengikut aturan pusingan stok.',
            'Membantu pelanggan mencari produk am dengan sopan dan merujuk soalan perubatan kepada ahli farmasi.',
          ],
        },
        summary: {
          zh: '极其注重核对准确度与有效期管理的药房助理求职者，踏实细致并严格遵守药房操作规范。',
          en: 'Detail-focused Pharmacy Assistant experienced in expiry verification, organized stock control, and polite customer support.',
          ms: 'Pembantu Farmasi yang fokus pada ketepatan semakan tarikh luput, susunan stok teratur, dan layanan pelanggan yang sopan.',
        },
        placeholders: {
          expTitle: 'e.g., Pharmacy Retail Assistant',
          expOrg: 'e.g., CarePlus Pharmacy',
          expRaw: 'e.g., Checked expiry dates, restocked vitamin shelves, and helped with checkout.',
          expBullets: 'One bullet per line, e.g.:\nAudited shelf expiry dates weekly and kept wellness displays organized.',
          education: 'e.g., Diploma in Pharmacy / Science · 2023',
          certifications: 'e.g., Good Distribution / Stock Handling Training',
          projects: 'Optional lab or community health booth',
          achievements: 'e.g., Zero expired stock left on floor during monthly audits.',
          portfolio: 'Optional link',
          summary: 'e.g., Careful Pharmacy Assistant committed to stock accuracy, cleanliness, and respectful customer service.',
        },
      },
    ],
  },
  {
    id: 'education',
    label: { zh: '教育与培训支持 (Education)', en: 'Education', ms: 'Pendidikan (Education)' },
    projectsRelevantByDefault: false,
    jobs: [
      {
        id: 'teaching_assistant',
        label: { zh: '助教 / 学习支持助理', en: 'Teaching Assistant', ms: 'Pembantu Pengajar' },
        coreSkills: [
          'Material Preparation',
          'Student Guidance',
          'Attendance & Grading Logs',
          'Clear Explanations',
          'Classroom Organization',
          'Patience & Empathy',
        ],
        toolSkills: ['Microsoft PowerPoint', 'Google Classroom', 'Word / Docs', 'Printable Worksheets', 'Attendance Sheet'],
        bullets: {
          zh: [
            '提前准备课堂讲义、练习纸与教具，协助教师维持有序的课堂节奏。',
            '用简洁分步的方式一对一或小组辅导学生理解作业要求。',
            '准确登记每日出勤与作业提交记录，及时整理教学资料文件夹。',
          ],
          en: [
            'Prepared lesson handouts, worksheets, and classroom equipment ahead of each session.',
            'Guided students in small groups using calm, step-by-step instructions.',
            'Recorded daily attendance and homework submissions accurately for teachers.',
          ],
          ms: [
            'Menyediakan bahan edaran, lembaran kerja, dan peralatan kelas sebelum sesi bermula.',
            'Membimbing pelajar dalam kumpulan kecil menggunakan penerangan berlangkah yang tenang.',
            'Merekod kehadiran harian dan penghantaran tugasan dengan tepat untuk guru.',
          ],
        },
        summary: {
          zh: '耐心细致、善于把知识点拆分成清晰步骤的助教求职者，熟悉课堂准备、出勤记录与一对一学习支持。',
          en: 'Patient and organized Teaching Assistant skilled in lesson preparation, calm step-by-step student support, and accurate classroom recordkeeping.',
          ms: 'Pembantu Pengajar yang sabar dan teratur dalam penyediaan bahan kelas, bimbingan pelajar berlangkah, dan rekod kehadiran yang tepat.',
        },
        placeholders: {
          expTitle: 'e.g., Teaching Assistant / Peer Tutor',
          expOrg: 'e.g., Learning Center / Primary School',
          expRaw: 'e.g., Printed worksheets, marked multiple-choice quizzes, and helped students with math exercises.',
          expBullets: 'One bullet per line, e.g.:\nPrepared weekly practice sheets and guided students through step-by-step problem sets.',
          education: 'e.g., Diploma / B.Ed. in Education · 2022 - 2025',
          certifications: 'e.g., Child Safeguarding / Peer Tutoring Certificate',
          projects: 'e.g., Created visual step cards to help younger students organize homework.',
          achievements: 'e.g., Helped tutoring group improve quiz completion consistently.',
          portfolio: 'Optional link',
          summary: 'e.g., Supportive Teaching Assistant dedicated to clear explanations, organized classroom materials, and encouraging student progress.',
        },
      },
      {
        id: 'tutor',
        label: { zh: '课业辅导老师 (Tutor)', en: 'Tutor', ms: 'Tutor' },
        coreSkills: ['1-on-1 Coaching', 'Lesson Planning', 'Homework Review', 'Progress Notes', 'Simple Explanations'],
        toolSkills: ['Google Slides', 'Practice Worksheets', 'Online Whiteboard', 'Progress Tracker'],
        bullets: {
          zh: [
            '根据学生理解进度将复杂题型拆解为简单小步，耐心陪伴练习。',
            '每次课后撰写简洁清晰的学习进度反馈，方便家长与学生查看重点。',
          ],
          en: [
            'Broke difficult topics into small, manageable steps tailored to each student’s learning pace.',
            'Tracked weekly homework progress and shared clear short summary notes.',
          ],
          ms: [
            'Memecahkan topik sukar kepada langkah kecil yang mudah difahami mengikut rentak pelajar.',
            'Merekod kemajuan latihan mingguan dan menyediakan nota ringkas yang jelas.',
          ],
        },
        summary: {
          zh: '注重因材施教与条理清晰讲解的课业辅导老师，擅长用耐心、视觉示例与分步引导帮助学生建立信心。',
          en: 'Structured and patient Tutor focused on clear step-by-step explanations, customized practice sheets, and encouraging feedback.',
          ms: 'Tutor yang sabar dan tersusun, memfokuskan penerangan berlangkah yang jelas dan bimbingan membina keyakinan pelajar.',
        },
        placeholders: {
          expTitle: 'e.g., Private / Center Subject Tutor',
          expOrg: 'e.g., Community Tuition Program',
          expRaw: 'e.g., Tutored 3 secondary students weekly in English and Mathematics.',
          expBullets: 'One bullet per line, e.g.:\nCreated simple step-by-step revision notes for weekly student tutoring sessions.',
          education: 'e.g., Bachelor’s Degree in Mathematics / English · 2024',
          certifications: 'e.g., Tutor Training Workshop',
          projects: 'Optional revision booklet',
          achievements: 'e.g., Students completed 100% of weekly practice assignments.',
          portfolio: 'Optional link',
          summary: 'e.g., Patient Tutor experienced in structured 1-on-1 lessons and clear revision guides.',
        },
      },
    ],
  },
  {
    id: 'engineering',
    label: { zh: '工程与技术制图 (Engineering)', en: 'Engineering', ms: 'Kejuruteraan (Engineering)' },
    projectsRelevantByDefault: true,
    jobs: [
      {
        id: 'junior_engineer',
        label: { zh: '初级工程师 / 助理工程师', en: 'Junior Engineer', ms: 'Jurutera Junior' },
        coreSkills: [
          'Technical Drawings & Specs',
          'Quality Inspection',
          'Preventive Maintenance',
          'Safety Compliance',
          'Root-Cause Checks',
          'Technical Reporting',
        ],
        toolSkills: ['AutoCAD', 'SolidWorks', 'MATLAB', 'Microsoft Excel', 'Measurement Calipers', 'Maintenance Log'],
        bullets: {
          zh: [
            '按工程图纸与尺寸公差核对零部件或设备安装状态，清晰记录检查数据。',
            '协助整理工程测试数据表与设备日常点检日志，及时上报异常偏差。',
            '严格执行现场安全规范与标准作业程序（SOP），保障测试过程稳定。',
          ],
          en: [
            'Reviewed engineering drawings and checked component dimensions against tolerance specs accurately.',
            'Recorded test measurements and routine equipment inspection logs in structured spreadsheets.',
            'Followed workplace safety rules and standard operating procedures across lab and site tasks.',
          ],
          ms: [
            'Menyemak lukisan kejuruteraan serta ukuran komponen mengikut had toleransi dengan tepat.',
            'Merekod data ujian dan log pemeriksaan peralatan harian ke dalam hamparan teratur.',
            'Mematuhi peraturan keselamatan kerja dan SOP dalam setiap tugasan makmal atau tapak.',
          ],
        },
        summary: {
          zh: '严谨注重规格与安全标准的初级工程师求职者，熟悉工程制图、质量点检与规范化技术记录编写。',
          en: 'Detail-oriented Junior Engineer with solid grounding in technical drawings, quality inspection, safety compliance, and structured engineering documentation.',
          ms: 'Jurutera Junior yang teliti dan berpegang kepada lukisan teknikal, pemeriksaan kualiti, pematuhan keselamatan, serta dokumentasi kejuruteraan yang kemas.',
        },
        placeholders: {
          expTitle: 'e.g., Junior Mechanical / Electrical Engineer Intern',
          expOrg: 'e.g., Manufacturing Plant / University Engineering Lab',
          expRaw: 'e.g., Checked CAD parts, logged test readings in Excel, and followed safety checklists.',
          expBullets: 'One bullet per line, e.g.:\nInspected prototype parts against CAD specifications and logged measurement results.',
          education: 'e.g., B.Eng. in Mechanical / Electrical Engineering · 2022 - 2026',
          certifications: 'e.g., BEM Graduate Engineer / OSHA Safety Card / AutoCAD Certified',
          projects: 'e.g., Automated Sorting Conveyor Prototype — Designed CAD frame and test checklist.',
          achievements: 'e.g., Final Year Capstone Design Award Nominee.',
          portfolio: 'Optional engineering portfolio link',
          summary: 'e.g., Methodical Junior Engineer trained in CAD drawings, tolerance checks, and safe systematic problem-solving.',
        },
      },
      {
        id: 'cad_technician',
        label: { zh: 'CAD 制图技术员', en: 'CAD Technician', ms: 'Juruteknik CAD' },
        coreSkills: ['2D/3D CAD Drafting', 'Blueprint Reading', 'Revision Control', 'Bill of Materials', 'Dimension Checking'],
        toolSkills: ['AutoCAD', 'SolidWorks', 'SketchUp', 'PDF Markup', 'Microsoft Excel'],
        bullets: {
          zh: [
            '根据工程师修改意见更新 2D/3D CAD 图纸并标注清晰版本号。',
            '核对图纸尺寸、图层命名与物料清单（BOM）一致性，减少施工返工。',
          ],
          en: [
            'Updated 2D and 3D CAD drawings cleanly based on engineer markups and revision notes.',
            'Checked dimensions, layer naming, and Bills of Materials (BOM) for consistency.',
          ],
          ms: [
            'Mengemas kini lukisan CAD 2D dan 3D mengikut semakan jurutera serta nota versi.',
            'Menyemak dimensi, penamaan lapisan, dan Senarai Bahan (BOM) untuk ketepatan.',
          ],
        },
        summary: {
          zh: '对尺寸精度与图层规范极度专注的 CAD 制图技术员，擅长图纸更新管理与清晰物料清单核对。',
          en: 'Precision-focused CAD Technician skilled in clean 2D/3D drafting, revision control, and accurate BOM verification.',
          ms: 'Juruteknik CAD yang mementingkan ketepatan dalam lukisan 2D/3D, kawalan semakan, dan pengesahan BOM.',
        },
        placeholders: {
          expTitle: 'e.g., CAD Drafting Trainee',
          expOrg: 'e.g., Civil / Mechanical Consultancy Firm',
          expRaw: 'e.g., Updated AutoCAD floor plans, checked layer standards, and exported PDF drawing sets.',
          expBullets: 'One bullet per line, e.g.:\nUpdated technical floor plans in AutoCAD following strict layer and revision standards.',
          education: 'e.g., Diploma in Engineering Technology (CAD) · 2022 - 2024',
          certifications: 'e.g., Autodesk AutoCAD Certified User',
          projects: 'e.g., Residential Floor Plan Drafting Package in AutoCAD.',
          achievements: 'e.g., Zero drawing revision rejects during internship.',
          portfolio: 'Optional portfolio link',
          summary: 'e.g., Careful CAD Technician experienced in AutoCAD drafting, blueprint reading, and revision accuracy.',
        },
      },
    ],
  },
  {
    id: 'other',
    label: { zh: '其他行业 / 自定义职位', en: 'Other / Custom Job Title', ms: 'Lain-lain / Jawatan Tersuai' },
    projectsRelevantByDefault: false,
    jobs: [
      {
        id: 'custom_job',
        label: { zh: '自定义目标职位', en: 'Custom Job Title', ms: 'Nama Jawatan Tersuai' },
        coreSkills: [
          'Following Instructions Accurately',
          'Attention to Detail',
          'Time Management',
          'Clear Written Communication',
          'Teamwork',
          'Task Organization',
          'Problem Solving',
          'Reliability & Punctuality',
        ],
        toolSkills: ['Checklists & SOPs', 'Microsoft Office', 'Google Workspace', 'Email Etiquette', 'Schedule Planning'],
        bullets: {
          zh: [
            '严格按操作清单与质量标准按时完成每日指派任务，减少遗漏和返工。',
            '用清晰简明的书面或口头方式及时反馈任务进度与发现的问题。',
            '按类别整理工具、文件或物料，保持工作区域安全整洁、井井有条。',
            '在忙碌时段冷静遵守优先顺序，与同事高效协同配合。',
          ],
          en: [
            'Followed daily checklists and standard procedures accurately to complete assigned tasks on time.',
            'Communicated task updates and practical questions clearly with supervisors and teammates.',
            'Organized tools, documents, and workspace supplies systematically to keep work areas tidy and safe.',
            'Stayed calm and dependable during busy periods while maintaining steady quality.',
          ],
          ms: [
            'Mematuhi senarai semak harian dan prosedur kerja dengan tepat bagi menyiapkan tugasan tepat waktu.',
            'Menyampaikan perkembangan tugasan serta soalan secara jelas kepada penyelia dan rakan kerja.',
            'Menyusun peralatan, dokumen, dan ruang kerja dengan kemas serta selamat.',
            'Kekal tenang dan boleh diharap semasa waktu sibuk sambil mengekalkan mutu kerja.',
          ],
        },
        summary: {
          zh: '踏实守时、注重细节与规范流程的求职者，善于通过清单与清晰沟通高质量完成日常工作任务。',
          en: 'Dependable and detail-oriented candidate focused on following clear instructions, maintaining organized workflows, and delivering reliable daily work.',
          ms: 'Calon yang teliti dan menepati masa, memfokuskan pematuhan arahan yang jelas, aliran kerja teratur, serta hasil kerja harian yang konsisten.',
        },
        placeholders: {
          expTitle: 'e.g., Assistant / Trainee / Volunteer Helper',
          expOrg: 'e.g., Company Name, School Club, or Community Event',
          expRaw: 'e.g., Describe in simple words what you did day to day and how you helped your team.',
          expBullets: 'One bullet per line, e.g.:\nCompleted daily tasks using step-by-step checklists and kept records accurate.',
          education: 'e.g., SPM / Diploma / Bachelor’s Degree & Year',
          certifications: 'e.g., Relevant certificate, workshop, or license (optional)',
          projects: 'e.g., Relevant personal, school, or community activity (optional).',
          achievements: 'e.g., Attendance recognition, competition prize, or project milestone (optional).',
          portfolio: 'Optional website or profile link',
          summary: 'e.g., Reliable candidate with strong attention to detail, clear communication, and consistent daily work habits.',
        },
      },
    ],
  },
];

export function isResumeTechRole(industryId?: string, jobTitle?: string): boolean {
  if (industryId === 'it') return true;
  const lower = (jobTitle || '').toLowerCase();
  if (!lower) return false;
  return /\b(software|developer|programmer|qa|tester|test automation|data analyst|cyber|it support|devops|frontend|backend|full[- ]?stack|python|javascript|typescript|sql|web dev|network tech)\b/.test(
    lower,
  );
}

export function inferIndustryFromJobTitle(jobTitle: string): ResumeIndustryId {
  const lower = jobTitle.toLowerCase().trim();
  if (!lower) return 'other';
  if (/\b(software|developer|programmer|it support|qa|tester|data analyst|cyber|devops|web|frontend|backend)\b/.test(lower)) {
    return 'it';
  }
  if (/\b(barista|cafe|coffee|waiter|waitress|service crew|kitchen|chef|restaurant|bakery|f&b)\b/.test(lower)) {
    return 'food_beverage';
  }
  if (/\b(sales assistant|store assistant|retail|cashier|merchandising|shop|promoter)\b/.test(lower)) {
    return 'retail';
  }
  if (/\b(admin|administrative|clerk|data entry|secretary|office assistant|coordinator|reception)\b/.test(lower)) {
    return /\bhotel|resort|guest|concierge\b/.test(lower) ? 'hospitality' : 'administration';
  }
  if (/\b(hotel|receptionist|housekeeping|hospitality|front desk|concierge)\b/.test(lower)) {
    return 'hospitality';
  }
  if (/\b(customer service|customer support|call center|helpdesk|support rep)\b/.test(lower)) {
    return 'customer_service';
  }
  if (/\b(marketing|social media|content|seo|copywriter|brand)\b/.test(lower)) {
    return 'marketing';
  }
  if (/\b(clinic|pharmacy|nurse|medical|healthcare|dental|caregiver|hospital)\b/.test(lower)) {
    return 'healthcare';
  }
  if (/\b(teach|tutor|educat|school|instructor|lecturer|trainer)\b/.test(lower)) {
    return 'education';
  }
  if (/\b(engineer|cad|drafting|technician|mechanical|electrical|civil|manufacturing)\b/.test(lower)) {
    return 'engineering';
  }
  return 'other';
}

function matchPresetInCatalog(
  industryId: ResumeIndustryId | '' | undefined,
  jobTitle: string | undefined,
): { industry: ResumeIndustryEntry; preset: ResumeJobPreset } {
  const cleanTitle = (jobTitle || '').trim();
  const lowerTitle = cleanTitle.toLowerCase();

  // Direct industry lookup if provided
  const matchedIndustry = RESUME_INDUSTRIES.find((i) => i.id === industryId);

  if (matchedIndustry) {
    if (lowerTitle) {
      const exactOrPartial = matchedIndustry.jobs.find((job) => {
        const names = [job.label.en, job.label.zh, job.label.ms].map((s) => s.toLowerCase());
        return names.some((n) => n === lowerTitle || lowerTitle.includes(n) || n.includes(lowerTitle));
      });
      if (exactOrPartial) {
        return { industry: matchedIndustry, preset: exactOrPartial };
      }
    }
    return { industry: matchedIndustry, preset: matchedIndustry.jobs[0] };
  }

  // Fallback: match by jobTitle across all industries if industry wasn't chosen yet
  if (lowerTitle) {
    const inferredId = inferIndustryFromJobTitle(cleanTitle);
    const inferredIndustry =
      RESUME_INDUSTRIES.find((i) => i.id === inferredId) ??
      RESUME_INDUSTRIES[RESUME_INDUSTRIES.length - 1];
    const presetMatch = inferredIndustry.jobs.find((job) => {
      const en = job.label.en.toLowerCase();
      return lowerTitle.includes(en) || en.includes(lowerTitle);
    });
    return {
      industry: inferredIndustry,
      preset: presetMatch ?? inferredIndustry.jobs[0],
    };
  }

  // Neutral non-IT default when nothing selected yet
  const otherIndustry = RESUME_INDUSTRIES[RESUME_INDUSTRIES.length - 1];
  return { industry: otherIndustry, preset: otherIndustry.jobs[0] };
}

export function resolveResumeRoleProfile(
  industryId?: ResumeIndustryId | '',
  jobTitle?: string,
): ResolvedResumeRoleProfile {
  const { industry, preset } = matchPresetInCatalog(industryId, jobTitle);
  const effectiveTitle = (jobTitle || '').trim() || (industryId ? preset.label.en : 'Target Role');
  const isTech = isResumeTechRole(industryId || industry.id, effectiveTitle);

  return {
    industryId: industryId || '',
    effectiveJobTitle: effectiveTitle,
    isTechRole: isTech,
    projectsRelevantByDefault: industry.projectsRelevantByDefault,
    coreSkillsHeading: isTech
      ? {
          zh: '核心编程语言与基础技能（点击添加）',
          en: 'Core Languages & Technical Skills',
          ms: 'Bahasa Teras & Kemahiran Teknikal',
        }
      : {
          zh: `核心岗位技能（适用于 ${effectiveTitle}）`,
          en: `Core Job Skills (${effectiveTitle})`,
          ms: `Kemahiran Teras Jawatan (${effectiveTitle})`,
        },
    toolSkillsHeading: isTech
      ? {
          zh: '框架、工具与运维系统（点击添加）',
          en: 'Frameworks, Tools & Systems',
          ms: 'Rangka Kerja, Alat & Sistem',
        }
      : {
          zh: '常用工具、系统与工作优势（点击添加）',
          en: 'Tools, Systems & Workplace Strengths',
          ms: 'Alat, Sistem & Kekuatan Kerja',
        },
    coreSkills: preset.coreSkills,
    toolSkills: preset.toolSkills,
    bullets: preset.bullets,
    summary: preset.summary,
    placeholders: preset.placeholders,
  };
}

export function extractJobPrepResumeSuggestions(
  jobPrepProfile: SavedJobPrepProfile | null | undefined,
): {
  coreSkills: string[];
  toolSkills: string[];
  keywords: string[];
  responsibilities: string[];
  qualifications: string[];
} {
  if (!jobPrepProfile) {
    return { coreSkills: [], toolSkills: [], keywords: [], responsibilities: [], qualifications: [] };
  }
  const coreSkills = [
    ...(jobPrepProfile.analysis.requiredTechnicalSkills || []),
    ...(jobPrepProfile.analysis.requiredSoftSkills || []),
  ]
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 12);
  const toolSkills = (jobPrepProfile.analysis.toolsAndTechnologies || [])
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10);
  const keywords = Array.from(new Set([...coreSkills, ...toolSkills])).slice(0, 14);
  return {
    coreSkills: Array.from(new Set(coreSkills)),
    toolSkills: Array.from(new Set(toolSkills)),
    keywords,
    responsibilities: (jobPrepProfile.analysis.jobResponsibilities || []).slice(0, 6),
    qualifications: (jobPrepProfile.analysis.qualifications || []).slice(0, 4),
  };
}
