import {
  ChecklistTask,
  InterviewDomainFocus,
  Language,
  WorkplaceCommResult,
  WorkplaceGuideResult,
  WorkplaceSimFeedback,
} from '../types';

export const INTERVIEW_DOMAINS: Array<{
  id: InterviewDomainFocus;
  label: { zh: string; en: string; ms: string };
}> = [
  { id: 'auto', label: { zh: '综合自动匹配岗位', en: 'Auto-match Role', ms: 'Padanan Automatik Mengikut Bidang' } },
  { id: 'programming', label: { zh: '编程与代码逻辑', en: 'Programming', ms: 'Pengaturcaraan & Logik Kod' } },
  { id: 'networking', label: { zh: '网络基础', en: 'Networking', ms: 'Asas Rangkaian' } },
  { id: 'databases', label: { zh: '数据库与 SQL', en: 'Databases', ms: 'Pangkalan Data & SQL' } },
  { id: 'cybersecurity', label: { zh: '网络安全', en: 'Cybersecurity', ms: 'Keselamatan Siber' } },
  { id: 'troubleshooting', label: { zh: '故障排查', en: 'Troubleshooting', ms: 'Penyelesaian Masalah' } },
  { id: 'it_fundamentals', label: { zh: 'IT 基础知识', en: 'IT Fundamentals', ms: 'Asas Teknologi Maklumat (IT)' } },
  { id: 'workplace_communication', label: { zh: '职场书面与团队沟通', en: 'Workplace Communication', ms: 'Komunikasi Tempat Kerja' } },
];

export interface StarterWorkplaceGuide {
  id: string;
  prompt: { zh: string; en: string; ms: string };
  guide: { zh: WorkplaceGuideResult; en: WorkplaceGuideResult; ms: WorkplaceGuideResult };
}

export const STARTER_WORKPLACE_GUIDES: StarterWorkplaceGuide[] = [
  {
    id: 'print_doc',
    prompt: {
      zh: '在公司怎么打印一份文件？',
      en: 'How do I print a document at work?',
      ms: 'Bagaimana cara mencetak dokumen di tempat kerja?',
    },
    guide: {
      zh: {
        taskTitle: '在办公室打印文件（分步指南）',
        overview: '按以下 5 个固定步骤操作即可完成打印，不需要猜测或匆忙操作。',
        steps: [
          '在电脑上打开你要打印的文件（PDF、Word 或网页）。',
          '按快捷键 Ctrl + P（Mac 按 Cmd + P），打开打印设置窗口。',
          '在「打印机 (Printer)」下拉菜单中，选择办公室指定的共享打印机名称。',
          '确认页数与单双面设置后，点击「打印 (Print)」。',
          '走到打印机旁，如果打印机需要刷员工卡，轻触刷卡区后再取走纸张。',
        ],
        unfamiliarTerms: [
          'Shared Printer（共享打印机）：连接到公司网络、全组同事都能使用的打印机。',
          'Print Queue（打印队列）：排在前面等待打印的文件列表。',
        ],
        example: '如果不确定选哪台打印机，可以问 IT 或同事：“请问我们部门常用的打印机名称是什么？”',
        safetyTip: '涉及保密文件时，点击打印后请尽快去打印机旁取走，避免遗留在托盘上。',
      },
      en: {
        taskTitle: 'How to Print a Document at Work',
        overview: 'Follow these 5 predictable steps. You do not need to rush.',
        steps: [
          'Open the file you want to print (PDF, Word, or document).',
          'Press Ctrl + P on Windows (or Cmd + P on Mac) to open the print box.',
          'Click the Printer dropdown and select your office or floor printer name.',
          'Check the page range and click Print.',
          'Walk to the printer. If the screen asks for a badge, tap your staff card to release the pages.',
        ],
        unfamiliarTerms: [
          'Print Queue: The list of documents waiting in line to print.',
          'Badge Release: Tapping your work ID card at the printer so your pages print safely.',
        ],
        example: 'If you are unsure which printer to pick, message a colleague: "Hi, what is the printer name for our team area?"',
        safetyTip: 'If your file has private client or company data, pick up your paper right away.',
      },
      ms: {
        taskTitle: 'Cara Mencetak Dokumen di Pejabat (Langkah demi Langkah)',
        overview: 'Ikuti 5 langkah tetap ini untuk mencetak dokumen dengan tenang tanpa tergesa-gesa.',
        steps: [
          'Buka fail yang ingin dicetak pada komputer (PDF, Word, atau halaman web).',
          'Tekan Ctrl + P pada Windows (atau Cmd + P pada Mac) untuk membuka tetingkap cetak.',
          'Pada senarai Printer, pilih nama pencetak pejabat atau tingkat anda.',
          'Semak julat halaman dan tekan Print.',
          'Pergi ke mesin pencetak. Jika skrin meminta kad pekerja, sentuh kad anda untuk mengambil kertas.',
        ],
        unfamiliarTerms: [
          'Print Queue: Senarai dokumen yang sedang menunggu giliran untuk dicetak.',
          'Badge Release: Menyentuh kad ID pekerja pada mesin pencetak supaya kertas keluar dengan selamat.',
        ],
        example: 'Jika tidak pasti pencetak mana yang betul, mesej rakan sekerja: "Hai, apakah nama pencetak untuk kawasan pasukan kita?"',
        safetyTip: 'Jika dokumen mengandungi data sulit syarikat atau pelanggan, ambil kertas anda dengan segera.',
      },
    },
  },
  {
    id: 'send_email',
    prompt: {
      zh: '如何给主管或同事发送一封专业的工作邮件？',
      en: 'How do I send a professional email?',
      ms: 'Bagaimana cara menghantar e-mel kerja yang profesional?',
    },
    guide: {
      zh: {
        taskTitle: '发送清晰专业的工作邮件',
        overview: '工作邮件不需要华丽词藻，重点是标题明确、一段只说一件事。',
        steps: [
          '填写「主题 (Subject)」：用 5-10 个字写明事项（例如：[项目名] 请求确认测试环境权限）。',
          '写上礼貌称呼：例如「Hi [名字],」或「[名字] 您好：」。',
          '第一句话直接说明目的或问题（不要铺垫太长）。',
          '如有多个问题或步骤，使用 1、2、3 编号列出，方便对方阅读和回复。',
          '结尾写「谢谢您」和你的名字，发件前核对收件人邮箱和附件是否已上传。',
        ],
        unfamiliarTerms: [
          'CC（抄送）：让相关同事也能看到邮件，但不要求他们必须处理。',
          'Thread（邮件串）：同一主题下的连续往来回复。',
        ],
        example: 'Subject: Question about Ticket #104\nHi Alex,\nI am working on Ticket #104. Could you please confirm which test database I should use?\nThank you,\nSam',
        safetyTip: '点击发送前 10 秒检查：收件人是否正确、附件是否已附上。',
      },
      en: {
        taskTitle: 'How to Send a Clear Professional Email',
        overview: 'Good work emails are short, polite, and direct. You do not need fancy wording.',
        steps: [
          'Write a clear Subject line (example: "Question about Task #104").',
          'Start with a simple greeting (example: "Hi Alex,").',
          'State your main point or question in the first 1-2 sentences.',
          'Use numbered points if you have more than one question.',
          'End with "Thank you," and your name. Check attachments before clicking Send.',
        ],
        unfamiliarTerms: [
          'CC (Carbon Copy): Including someone so they stay informed without needing to reply.',
          'Sign-off: The short closing line before your name, such as "Best regards," or "Thank you,".',
        ],
        example: 'Subject: Clarification on QA Checklist\nHi Taylor,\nI finished steps 1-3 on the login test. Should I test mobile view today as well?\nThank you,\nJordan',
        safetyTip: 'Double-check the To and CC fields before hitting Send.',
      },
      ms: {
        taskTitle: 'Cara Menghantar E-mel Kerja yang Jelas dan Profesional',
        overview: 'E-mel kerja yang baik adalah ringkas, sopan, dan terus kepada maksud. Tidak perlu ayat yang rumit.',
        steps: [
          'Tulis baris Subject yang jelas (contoh: "Pertanyaan tentang Tugasan #104").',
          'Mulakan dengan sapaan ringkas (contoh: "Salam sejahtera Encik Alex,").',
          'Nyatakan tujuan atau soalan utama dalam 1-2 ayat pertama.',
          'Gunakan nombor 1, 2, 3 jika terdapat lebih daripada satu soalan.',
          'Akhiri dengan "Terima kasih," dan nama anda. Semak lampiran sebelum menekan Send.',
        ],
        unfamiliarTerms: [
          'CC (Carbon Copy): Menyertakan rakan sekerja supaya mereka tahu perkembangan tanpa perlu membalas.',
          'Sign-off: Ayat penutup ringkas sebelum nama anda, seperti "Terima kasih," atau "Yang benar,".',
        ],
        example: 'Subject: Pengesahan Senarai Semak QA\nHai Taylor,\nSaya sudah selesai langkah 1-3 untuk ujian log masuk. Perlukah saya uji paparan mudah alih hari ini juga?\nTerima kasih,\nAmir',
        safetyTip: 'Semak ruangan To, CC, dan lampiran selama 10 saat sebelum menekan butang Send.',
      },
    },
  },
  {
    id: 'join_meeting',
    prompt: {
      zh: '如何顺利参加公司线上会议（Teams / Zoom / Meet）？',
      en: 'How do I join an online meeting?',
      ms: 'Bagaimana cara menyertai mesyuarat dalam talian (Teams / Zoom / Meet)?',
    },
    guide: {
      zh: {
        taskTitle: '参加线上工作会议（分步指南）',
        overview: '提前 3 分钟准备好音频和麦克风设置，可以大幅降低临时手忙脚乱的压力。',
        steps: [
          '在会议开始前 5 分钟，打开日历邀请或邮件，找到「Join Meeting（加入会议）」链接。',
          '点击链接打开会议窗口（浏览器或桌面客户端）。',
          '在正式进入前，先将麦克风设为「静音 (Mute)」，确认扬声器或耳机声音正常。',
          '点击「立即加入 (Join Now)」。如果不知道是否需要开摄像头，可以先看其他参会者或提前用文字确认。',
          '需要发言时再取消静音；如果有听力或理解吃力，可打开「实时字幕 (Captions)」或用聊天框打字回复。',
        ],
        unfamiliarTerms: [
          'Lobby / Waiting Room（等候室）：需要主持人点击允许后才能进入会议的暂存页面。',
          'Live Captions（实时字幕）：会议软件自动生成的文字字幕，帮助跟上对话内容。',
        ],
        example: '如果在聊天框回复更舒服，可以打字：“我的麦克风暂时不便，我在文字区同步更新：[内容]”。',
        safetyTip: '进入会议后先保持静音，轮到自己说话时再开启麦克风，这样最稳妥。',
      },
      en: {
        taskTitle: 'How to Join an Online Work Meeting',
        overview: 'Checking your mic and audio 3 minutes early helps keep online meetings calm.',
        steps: [
          'Open your calendar invite or email 3-5 minutes before the start time.',
          'Click the meeting link (Teams, Google Meet, or Zoom).',
          'On the preview screen, turn your microphone OFF (Mute) first.',
          'Check that your headphones or speakers are selected, then click Join.',
          'Turn on Live Captions if helpful, and unmute only when it is your turn to speak—or use the meeting chat.',
        ],
        unfamiliarTerms: [
          'Mute: Turning off your microphone so background sound is not heard.',
          'Waiting Room / Lobby: A screen where you wait calmly until the host lets you in.',
        ],
        example: 'In meeting chat: "Hi everyone, I am listening in. I will type any quick updates here."',
        safetyTip: 'Keep a glass of water and a notepad ready before clicking Join.',
      },
      ms: {
        taskTitle: 'Cara Menyertai Mesyuarat Kerja Dalam Talian',
        overview: 'Menyemak mikrofon dan audio 3 minit lebih awal membantu anda masuk ke mesyuarat dengan tenang.',
        steps: [
          'Buka jemputan kalendar atau e-mel 3-5 minit sebelum mesyuarat bermula.',
          'Klik pautan mesyuarat (Teams, Google Meet, atau Zoom).',
          'Pada skrin pratonton, matikan mikrofon (Mute) terlebih dahulu.',
          'Pastikan fon kepala atau pembesar suara yang betul dipilih, kemudian klik Join.',
          'Hidupkan Live Captions jika perlu, dan nyahsenyap hanya apabila giliran anda bercakap atau gunakan ruangan chat.',
        ],
        unfamiliarTerms: [
          'Mute: Mematikan mikrofon supaya bunyi latar belakang tidak kedengaran.',
          'Waiting Room / Lobby: Skrin menunggu sebentar sehingga penganjur membenarkan anda masuk.',
        ],
        example: 'Di ruangan chat mesyuarat: "Hai semua, saya mendengar dari sini. Saya akan taip kemas kini ringkas dalam chat."',
        safetyTip: 'Sentiasa kekalkan mod Mute selepas masuk sehingga tiba giliran anda untuk bercakap.',
      },
    },
  },
  {
    id: 'report_tech',
    prompt: {
      zh: '工作时遇到软件报错或电脑故障，该如何清楚上报？',
      en: 'How do I report a technical problem?',
      ms: 'Bagaimana cara melaporkan masalah teknikal atau ralat sistem?',
    },
    guide: {
      zh: {
        taskTitle: '清晰上报技术故障或软件问题',
        overview: '把「你做了什么」「屏幕出现了什么」「你期望什么」写清楚，就是最好的故障报告。',
        steps: [
          '先截一张完整包含报错提示的屏幕截图（Windows 可按 Win + Shift + S）。',
          '记录发生问题的时间，以及你刚刚点击了哪个按钮或执行了哪条命令。',
          '写下 2 句话说明：1）你原本想做什么；2）系统实际出现了什么错误。',
          '如果有错误代码（如 Error 500 或 Permission Denied），原样复制下来。',
          '把截图和这 3 项信息发到 IT 支持工单系统或发给指定负责人。',
        ],
        unfamiliarTerms: [
          'Ticket（工单）：用来记录并追踪技术问题处理进度的正式条目。',
          'Reproduce（复现）：按照同样步骤再次让错误出现，方便工程师排查。',
        ],
        example: '“上午 10:15 我在登录测试系统时点击 Submit，页面提示 Error 403 Permission Denied（见截图）。请问需要为我开通哪个权限组？”',
        safetyTip: '截图中不要包含密码或个人银行/隐私信息；有疑问先发给 IT 支持同事。',
      },
      en: {
        taskTitle: 'How to Report a Technical Problem Clearly',
        overview: 'A clear bug or tech report only needs three facts: what you tried, what happened, and a screenshot.',
        steps: [
          'Take a clear screenshot of the error message on your screen.',
          'Copy any exact error text or error code (for example: "Error 403").',
          'Write down the 1-2 steps you clicked right before the problem happened.',
          'Note what you expected to happen versus what actually happened.',
          'Send those details and the screenshot to IT Support or your team ticket system.',
        ],
        unfamiliarTerms: [
          'Ticket: An official request logged in a helpdesk tool so IT can track and fix it.',
          'Screenshot: A picture of your screen showing the exact error.',
        ],
        example: '"Hi IT Support, at 10:15 AM I clicked Login on the staging portal and got Error 403 (screenshot attached). Could you check my account access?"',
        safetyTip: 'Never share your password in a screenshot or chat message.',
      },
      ms: {
        taskTitle: 'Cara Melaporkan Masalah Teknikal dengan Jelas',
        overview: 'Laporan teknikal yang baik hanya perlukan tiga fakta: apa yang dicuba, apa yang berlaku, dan tangkapan skrin.',
        steps: [
          'Ambil tangkapan skrin (screenshot) yang jelas bagi mesej ralat pada skrin.',
          'Salin teks ralat atau kod ralat yang tepat (contoh: "Error 403").',
          'Catatkan 1-2 langkah yang anda klik sejurus sebelum ralat berlaku.',
          'Nyatakan apa yang sepatutnya berlaku berbanding apa yang benar-benar terjadi.',
          'Hantar maklumat tersebut bersama tangkapan skrin kepada Sokongan IT atau sistem tiket pasukan.',
        ],
        unfamiliarTerms: [
          'Ticket: Rekod permintaan rasmi dalam sistem bantuan supaya pasukan IT dapat menjejak dan menyelesaikannya.',
          'Reproduce: Mengulangi langkah yang sama untuk memunculkan ralat semula supaya jurutera mudah menyemak.',
        ],
        example: '"Hai Sokongan IT, pada jam 10:15 pagi saya klik Log Masuk di portal ujian dan keluar Error 403 (gambar dilampirkan). Boleh semak akses akaun saya?"',
        safetyTip: 'Jangan sekali-kali menyertakan kata laluan atau maklumat peribadi dalam tangkapan skrin.',
      },
    },
  },
  {
    id: 'unclear_instruction',
    prompt: {
      zh: '听不懂主管交代的工作指令时，该怎么办？',
      en: 'What should I do if I cannot understand my supervisor’s instructions?',
      ms: 'Apa perlu dibuat jika arahan penyelia kurang jelas?',
    },
    guide: {
      zh: {
        taskTitle: '当主管的指令不够清楚时怎么处理',
        overview: '向主管确认细节是负责任的表现，说明你想把事情一次做对。',
        steps: [
          '先深呼吸停顿一下，把你已经听懂的部分在笔记本上写下来。',
          '圈出具体不明确的地方（例如：完成时间、文件放在哪里、要做到什么程度）。',
          '用你理解的话复述一遍给主管听，例如：“我想确认一下，第一步是不是先做 A，再发给您？”',
          '如果口头记不住，礼貌请求对方发一段简短文字或条目清单。',
          '确认好后再按确认后的清单一步步开始。',
        ],
        unfamiliarTerms: [
          'Deliverable（交付物）：任务完成后需要交出的最终文件、代码或结果。',
          'Action Items（待办事项）：拆解好的具体行动步骤。',
        ],
        example: '“谢谢您的安排。为了确保我完全按您的要求完成，请问可以把这几个关键步骤简单文字发我一下吗？另外这个任务希望什么时候前完成？”',
        safetyTip: '宁可多确认 1 分钟，也比猜着做错更省时间。',
      },
      en: {
        taskTitle: 'What to Do When Instructions Are Unclear',
        overview: 'Asking to confirm steps shows care and accuracy. You do not have to guess.',
        steps: [
          'Pause and write down the parts of the instruction you already understood.',
          'Identify the exact part that feels unclear (the deadline, the tool, or the first step).',
          'Repeat back what you understood in one short sentence to check.',
          'Politely ask for a quick written summary or bullet list if spoken instructions went fast.',
          'Start with step 1 once you both agree on the plan.',
        ],
        unfamiliarTerms: [
          'Clarification: Asking a short question so you are 100% sure what is expected.',
          'Deadline: The exact date and time a task should be finished.',
        ],
        example: '"Thank you for explaining this. Just to make sure I do it right: should I finish Step 1 first and send it by 4 PM? A quick 2-line message would also help me track it."',
        safetyTip: 'Confirming early prevents mistakes and saves time for both you and your manager.',
      },
      ms: {
        taskTitle: 'Cara Bertindak Apabila Arahan Penyelia Kurang Jelas',
        overview: 'Bertanya untuk mengesahkan langkah menunjukkan anda teliti dan bertanggungjawab. Anda tidak perlu meneka.',
        steps: [
          'Berhenti sejenak dan catatkan bahagian arahan yang sudah anda fahami.',
          'Kenal pasti bahagian tepat yang kurang jelas (tarikh akhir, lokasi fail, atau langkah pertama).',
          'Ulang semula kefahaman anda dalam satu ayat pendek untuk pengesahan.',
          'Minta ringkasan bertulis atau senarai pendek secara sopan jika arahan lisan terlalu laju.',
          'Mulakan langkah 1 setelah kedua-dua pihak bersetuju dengan pelan tersebut.',
        ],
        unfamiliarTerms: [
          'Clarification (Pengesahan): Bertanya soalan ringkas supaya anda 100% pasti apa yang dikehendaki.',
          'Deadline: Tarikh dan masa tepat sesuatu tugasan perlu disiapkan.',
        ],
        example: '"Terima kasih atas penerangan tadi. Sekadar memastikan saya buat dengan betul: perlukah saya siapkan Langkah 1 dahulu dan hantar sebelum 4 petang? Mesej ringkas 2 baris juga amat membantu."',
        safetyTip: 'Mengambil masa 1 minit untuk mengesahkan lebih menjimatkan masa daripada meneka dan tersalah buat.',
      },
    },
  },
];

export interface CommScenarioTemplate {
  id: string;
  label: { zh: string; en: string; ms: string };
  description: { zh: string; en: string; ms: string };
  templates: Record<
    Language,
    Record<'simple' | 'professional', Record<'short' | 'email', WorkplaceCommResult>>
  >;
}

export const WORKPLACE_COMM_SCENARIOS: CommScenarioTemplate[] = [
  {
    id: 'clarify_supervisor',
    label: {
      zh: '向主管确认任务细节',
      en: 'Ask supervisor for clarification',
      ms: 'Minta pengesahan perincian tugasan daripada penyelia',
    },
    description: {
      zh: '当你不确定任务优先级、具体格式或期望结果时使用',
      en: 'Use when you want to verify expectations, format, or priority',
      ms: 'Gunakan apabila anda ingin memastikan keutamaan, format, atau jangkaan tugas',
    },
    templates: {
      zh: {
        simple: {
          short: {
            subject: '确认任务要求',
            message: '您好 [主管名字]，我想确认一下 [任务名称] 的要求。请问我需要先完成 [部分A] 吗？大概什么时候需要交呢？谢谢！',
            whyItWorks: '直接说出想确认的两个具体问题，主管一眼就能回复。',
          },
          email: {
            subject: '关于 [任务名称] 要求的简单确认',
            message: '[主管名字] 您好：\n\n我正在准备开始 [任务名称]。为了确保结果符合您的要求，想和您确认两点：\n1. 我需要先重点完成 [部分A] 吗？\n2. 这项任务希望在什么时候前完成？\n\n谢谢您的指导！\n[你的名字]',
            whyItWorks: '使用编号提问，降低对方阅读负担，也方便直接逐条回复。',
          },
        },
        professional: {
          short: {
            subject: '确认任务细节',
            message: 'Hi [主管名字]，我已收到 [任务名称] 的安排。为确保交付内容准确，想向您确认一下具体验收标准及预期完成时间，方便时请简要回复，非常感谢。',
            whyItWorks: '语气稳重专业，同时体现主动把控质量的态度。',
          },
          email: {
            subject: '请求确认：[任务名称] 的执行细节与时间节点',
            message: '[主管名字] 您好：\n\n感谢您安排 [任务名称]。在正式开始推进前，我希望与您确认以下执行细节，以确保交付结果符合预期：\n1. 核心范围是否以 [部分A] 为主？\n2. 预期提交的时间节点是 [日期/时间] 吗？\n\n确认后我将立即按计划推进。感谢您的时间！\n\n此致\n[你的名字]',
            whyItWorks: '清晰列出待确认范围与时间节点，适合正式项目沟通。',
          },
        },
      },
      en: {
        simple: {
          short: {
            subject: 'Quick check on task',
            message: 'Hi [Manager Name], I am starting [Task Name]. Should I finish [Part A] first, and what time would you like it ready? Thank you!',
            whyItWorks: 'Direct, polite, and asks two specific easy-to-answer questions.',
          },
          email: {
            subject: 'Quick clarification on [Task Name]',
            message: 'Hi [Manager Name],\n\nI am getting started on [Task Name]. Could you please confirm two quick details so I do this right?\n1. Should I focus on [Part A] first?\n2. What is the deadline for this task?\n\nThank you,\n[Your Name]',
            whyItWorks: 'Numbered questions make it easy for your supervisor to reply clearly.',
          },
        },
        professional: {
          short: {
            subject: 'Clarifying scope on [Task Name]',
            message: 'Hi [Manager Name], thank you for assigning [Task Name]. Before I dive in, could you confirm the expected output format and target deadline so I align with your priorities?',
            whyItWorks: 'Polite, structured, and focuses on aligning with team priorities.',
          },
          email: {
            subject: 'Confirmation of Scope and Timeline: [Task Name]',
            message: 'Dear [Manager Name],\n\nThank you for sharing the details for [Task Name]. To ensure my work matches your expectations, could you kindly confirm:\n1. Whether [Part A] is the main priority for this round.\n2. Your preferred submission date and format.\n\nOnce confirmed, I will proceed right away.\n\nBest regards,\n[Your Name]',
            whyItWorks: 'Standard professional structure with clear action points.',
          },
        },
      },
      ms: {
        simple: {
          short: {
            subject: 'Semak keperluan tugasan',
            message: 'Hai [Nama Penyelia], saya sedang memulakan [Nama Tugasan]. Perlukah saya siapkan [Bahagian A] dahulu, dan pukul berapa perlu dihantar? Terima kasih!',
            whyItWorks: 'Ringkas, sopan, dan menanyakan dua soalan khusus yang mudah dijawab.',
          },
          email: {
            subject: 'Pengesahan ringkas tentang [Nama Tugasan]',
            message: 'Hai [Nama Penyelia],\n\nSaya akan memulakan [Nama Tugasan]. Boleh saya sahkan dua perkara supaya hasilnya tepat?\n1. Adakah saya perlu utamakan [Bahagian A] dahulu?\n2. Bilakah tarikh atau masa akhir penghantaran?\n\nTerima kasih,\n[Nama Anda]',
            whyItWorks: 'Soalan bernombor memudahkan penyelia memberi jawapan yang tepat.',
          },
        },
        professional: {
          short: {
            subject: 'Pengesahan skop [Nama Tugasan]',
            message: 'Hai [Nama Penyelia], terima kasih atas tugasan [Nama Tugasan]. Sebelum saya mula, boleh sahkan format hasil dan tarikh akhir yang diharapkan supaya selari dengan keutamaan pasukan?',
            whyItWorks: 'Nada profesional, teratur, dan memfokuskan pada ketepatan hasil kerja.',
          },
          email: {
            subject: 'Pengesahan Skop & Garis Masa: [Nama Tugasan]',
            message: 'Salam sejahtera [Nama Penyelia],\n\nTerima kasih kerana berkongsi tugasan [Nama Tugasan]. Bagi memastikan hasil kerja menepati jangkaan anda, mohon pengesahan:\n1. Adakah [Bahagian A] menjadi keutamaan pusingan ini?\n2. Tarikh akhir dan format penghantaran pilihan anda?\n\nSetelah disahkan, saya akan teruskan pelaksanaannya.\n\nYang benar,\n[Nama Anda]',
            whyItWorks: 'Struktur e-mel rasmi dengan titik pengesahan yang jelas.',
          },
        },
      },
    },
  },
  {
    id: 'inform_problem',
    label: {
      zh: '通知同事发现了系统或流程问题',
      en: 'Inform a colleague about a problem',
      ms: 'Maklumkan rakan sekerja tentang ralat atau masalah sistem',
    },
    description: {
      zh: '发现 Bug、报错或环境异常时，冷静清楚地同步给同事',
      en: 'Calmly share an error, bug, or blocker with a teammate',
      ms: 'Kongsikan ralat, pepijat, atau halangan teknikal secara tenang dan berfakta',
    },
    templates: {
      zh: {
        simple: {
          short: {
            subject: '同步一个发现的问题',
            message: 'Hi [同事名字]，我在处理 [模块/任务] 时遇到了一个报错：[报错内容]。我已经截图了，你有空时能一起看一下吗？',
            whyItWorks: '只陈述客观现象并附上已做准备（截图），不带指责语气。',
          },
          email: {
            subject: '问题同步：[模块/任务] 出现报错',
            message: '[同事名字] 您好：\n\n我在操作 [模块/任务] 时遇到了一个问题想同步给您：\n- 出现的情况：[报错内容]\n- 我尝试的操作：[步骤]\n\n附件是报错截图，方便时请告诉我下一步建议怎么处理，谢谢！\n[你的名字]',
            whyItWorks: '用事实清单呈现现象和已排查步骤，减少来回追问。',
          },
        },
        professional: {
          short: {
            subject: '异常状态同步',
            message: 'Hi [同事名字]，在执行 [模块/任务] 测试期间发现异常：[报错内容]。目前可能影响后续进度，我已整理日志与截图，方便时请协助排查，谢谢。',
            whyItWorks: '简明说明问题影响与附件准备，专业高效。',
          },
          email: {
            subject: '异常情况反馈：[模块/任务] 运行报错',
            message: '[同事名字] 您好：\n\n向您同步一个在 [模块/任务] 中发现的技术异常：\n- 现象描述：[报错内容]\n- 复现路径：[简要步骤]\n- 影响范围：[当前受影响的功能]\n\n相关日志与截图已附于邮件中。期待您的排查建议，谢谢！\n\n[你的名字]',
            whyItWorks: '符合 IT 团队排错习惯，结构一目了然。',
          },
        },
      },
      en: {
        simple: {
          short: {
            subject: 'Found an issue',
            message: 'Hi [Colleague Name], I found an error while working on [Task/System]: [Error message]. I took a screenshot—can you take a look when free?',
            whyItWorks: 'States the exact error calmly and shows you already saved a screenshot.',
          },
          email: {
            subject: 'Issue found in [Task/System]',
            message: 'Hi [Colleague Name],\n\nI noticed a technical issue while working on [Task/System]:\n- What happened: [Error message]\n- Steps I tried: [1-2 steps]\n\nI attached a screenshot. Could you let me know how we should handle this?\n\nThank you,\n[Your Name]',
            whyItWorks: 'Short bullet list helps teammates understand the bug in seconds.',
          },
        },
        professional: {
          short: {
            subject: 'Issue alert on [Task/System]',
            message: 'Hi [Colleague Name], flagging an issue in [Task/System] ([Error message]). I have captured the logs and screenshot—let me know when you have a moment to review.',
            whyItWorks: 'Proactive, factual, and shows good engineering habits.',
          },
          email: {
            subject: 'Bug / Blocker Report: [Task/System]',
            message: 'Hi [Colleague Name],\n\nI would like to flag an issue encountered in [Task/System]:\n- Observed behavior: [Error message]\n- Steps to reproduce: [Brief steps]\n- Impact: [What is currently blocked]\n\nRelevant logs and screenshots are attached. Please advise on next steps.\n\nBest regards,\n[Your Name]',
            whyItWorks: 'Clear engineering summary covering symptom, repro, and impact.',
          },
        },
      },
      ms: {
        simple: {
          short: {
            subject: 'Makluman isu ditemui',
            message: 'Hai [Nama Rakan], saya terjumpa ralat semasa mengerjakan [Tugasan/Sistem]: [Mesej Ralat]. Saya sudah ambil tangkapan skrin—boleh semak bersama apabila anda lapang?',
            whyItWorks: 'Menyatakan fakta ralat dengan tenang serta bukti tangkapan skrin.',
          },
          email: {
            subject: 'Isu ditemui dalam [Tugasan/Sistem]',
            message: 'Hai [Nama Rakan],\n\nSaya menemui isu teknikal semasa bekerja pada [Tugasan/Sistem]:\n- Apa yang berlaku: [Mesej Ralat]\n- Langkah yang telah dicuba: [1-2 langkah]\n\nSaya lampirkan tangkapan skrin. Boleh maklumkan langkah seterusnya?\n\nTerima kasih,\n[Nama Anda]',
            whyItWorks: 'Senarai ringkas membantu rakan sekerja memahami isu dalam beberapa saat.',
          },
        },
        professional: {
          short: {
            subject: 'Laporan isu pada [Tugasan/Sistem]',
            message: 'Hai [Nama Rakan], memaklumkan isu pada [Tugasan/Sistem] ([Mesej Ralat]). Saya telah menyimpan log dan tangkapan skrin—mohon semak apabila berkelapangan.',
            whyItWorks: 'Proaktif, jelas, dan menunjukkan tabiat kejuruteraan yang baik.',
          },
          email: {
            subject: 'Laporan Pepijat / Halangan: [Tugasan/Sistem]',
            message: 'Salam sejahtera [Nama Rakan],\n\nSaya ingin melaporkan isu yang ditemui dalam [Tugasan/Sistem]:\n- Tingkah laku ralat: [Mesej Ralat]\n- Langkah ulangan: [Langkah ringkas]\n- Kesan: [Bahagian yang terhalang]\n\nLog dan tangkapan skrin berkaitan dilampirkan. Mohon pandangan anda untuk langkah pembaikan.\n\nYang benar,\n[Nama Anda]',
            whyItWorks: 'Ringkasan teknikal kemas meliputi gejala, langkah ulangan, dan kesan.',
          },
        },
      },
    },
  },
  {
    id: 'ask_help_unfamiliar',
    label: {
      zh: '针对不熟悉的新任务请求帮助',
      en: 'Ask for help with an unfamiliar task',
      ms: 'Minta bantuan untuk tugasan baru yang belum biasa',
    },
    description: {
      zh: '第一次接触某个工具、权限或流程时，得体地请教',
      en: 'Politely ask for guidance when a tool or task is new to you',
      ms: 'Bertanya dengan sopan apabila menggunakan alat atau aliran kerja baharu',
    },
    templates: {
      zh: {
        simple: {
          short: {
            subject: '请教一个新任务做法',
            message: 'Hi [名字]，这是我第一次处理 [新任务]。我先看了相关文档，但对 [具体一步] 还不太确定。方便教我一下或发我参考例子吗？谢谢！',
            whyItWorks: '说明自己已先看文档，再指出具体卡在哪一步，别人很乐意帮。',
          },
          email: {
            subject: '请教：[新任务] 的操作步骤',
            message: '[名字] 您好：\n\n我正在学习处理 [新任务]。这是我第一次操作，我已经完成了前面的准备，但在 [具体一步] 这里想确认一下正确做法。\n\n请问有操作指南（Runbook）或者您方便简单示范一下吗？感谢您的帮助！\n[你的名字]',
            whyItWorks: '表现出主动学习态度，并具体请求指南或示范。',
          },
        },
        professional: {
          short: {
            subject: '请教任务流程确认',
            message: 'Hi [名字]，我首次负责 [新任务]，目前已完成前期资料查阅，想就 [具体一步] 向您请教标准操作流程，避免后续返工，方便时请指导 5 分钟，谢谢。',
            whyItWorks: '点明预估只需 5 分钟，对方更容易安排时间。',
          },
          email: {
            subject: '请教与流程确认：首次处理 [新任务]',
            message: '[名字] 您好：\n\n这是我第一次负责 [新任务]。在独立完成前，我已查阅现有文档并整理了步骤，但对 [具体一步] 的标准做法仍需确认。\n\n请问团队是否有现成的参考文档，或您方便在合适时间给予简短指导？感谢支持！\n\n此致\n[你的名字]',
            whyItWorks: '体现认真负责和尊重他人时间的沟通素养。',
          },
        },
      },
      en: {
        simple: {
          short: {
            subject: 'Help with new task',
            message: 'Hi [Name], this is my first time doing [Task]. I checked the notes, and I am unsure about [Specific Step]. Could you share an example or show me quickly?',
            whyItWorks: 'Shows what you already tried and narrows down the exact step you need.',
          },
          email: {
            subject: 'Question on how to do [Task]',
            message: 'Hi [Name],\n\nThis is my first time working on [Task]. I reviewed the documentation, and I want to make sure I handle [Specific Step] properly.\n\nIs there a guide or past example I can follow? Thank you for your help!\n\n[Your Name]',
            whyItWorks: 'Friendly and asks directly for a concrete guide or example.',
          },
        },
        professional: {
          short: {
            subject: 'Guidance request on [Task]',
            message: 'Hi [Name], as this is my first time handling [Task], could I borrow 5 minutes or check a reference doc for [Specific Step] to make sure I follow our team standard?',
            whyItWorks: 'Respects your teammate’s time and shows commitment to team standards.',
          },
          email: {
            subject: 'Request for Quick Walkthrough: [Task]',
            message: 'Hi [Name],\n\nI am taking on [Task] for the first time. I have reviewed the available notes and mapped out the initial steps, though I would appreciate brief guidance on [Specific Step] to ensure accuracy.\n\nWould you have an existing runbook I can read, or 5 minutes for a quick walkthrough?\n\nBest regards,\n[Your Name]',
            whyItWorks: 'Balanced, confident, and asks for written or quick guidance.',
          },
        },
      },
      ms: {
        simple: {
          short: {
            subject: 'Bantuan untuk tugasan baru',
            message: 'Hai [Nama], ini kali pertama saya buat [Tugasan]. Saya sudah semak nota, cuma kurang pasti pada [Langkah Tertentu]. Boleh kongsi contoh atau tunjukkan sebentar?',
            whyItWorks: 'Menunjukkan usaha awal membaca nota sebelum bertanya bahagian yang spesifik.',
          },
          email: {
            subject: 'Soalan tentang cara menjalankan [Tugasan]',
            message: 'Hai [Nama],\n\nIni kali pertama saya mengendalikan [Tugasan]. Saya telah membaca dokumen berkaitan dan mahu pastikan saya buat [Langkah Tertentu] dengan betul.\n\nAdakah panduan atau contoh lepas yang boleh saya rujuk? Terima kasih!\n\n[Nama Anda]',
            whyItWorks: 'Mesra dan terus meminta panduan bertulis atau contoh rujukan.',
          },
        },
        professional: {
          short: {
            subject: 'Permohonan panduan untuk [Tugasan]',
            message: 'Hai [Nama], memandangkan ini kali pertama saya menguruskan [Tugasan], boleh saya pinjam 5 minit atau rujuk dokumen piawai bagi [Langkah Tertentu] supaya mengikut standard pasukan?',
            whyItWorks: 'Menghormati masa rakan sekerja dan menunjukkan komitmen terhadap kualiti.',
          },
          email: {
            subject: 'Permohonan Panduan Ringkas: [Tugasan]',
            message: 'Salam sejahtera [Nama],\n\nSaya sedang mengendalikan [Tugasan] buat pertama kali. Saya telah meneliti nota sedia ada dan menyusun langkah awal, namun menghargai bimbingan ringkas untuk [Langkah Tertentu] bagi memastikan ketepatan.\n\nAdakah runbook sedia ada yang boleh saya baca, atau 5 minit untuk penerangan ringkas?\n\nYang benar,\n[Nama Anda]',
            whyItWorks: 'Seimbang, yakin, dan memberi pilihan panduan bertulis atau penerangan singkat.',
          },
        },
      },
    },
  },
  {
    id: 'request_extra_time',
    label: {
      zh: '需要申请更多时间完成任务',
      en: 'Request extra time',
      ms: 'Minta tambahan masa untuk siapkan tugasan',
    },
    description: {
      zh: '当任务比预期复杂或同时遇到阻塞时，提前礼貌同步新的时间预期',
      en: 'Calmly communicate early when a task takes longer than planned',
      ms: 'Maklumkan lebih awal secara sopan apabila tugasan mengambil masa lebih lama daripada jangkaan',
    },
    templates: {
      zh: {
        simple: {
          short: {
            subject: '任务进度与时间更新',
            message: 'Hi [主管名字]，我目前完成了 [任务] 的 [已做部分]，但因为遇到 [具体原因]，需要多一点时间。我可以在 [新时间] 前完成，可以吗？',
            whyItWorks: '先说明已完成进度，再给出明确的新时间点，让人感到安心。',
          },
          email: {
            subject: '进度更新：申请将 [任务] 调整至 [新时间] 提交',
            message: '[主管名字] 您好：\n\n向您同步 [任务] 的当前进度：目前我已完成 [已做部分]。由于遇到了 [具体原因]，为了保证质量不错漏，希望能将提交时间延后到 [新时间]。\n\n如果这项任务非常紧急需要先交一部分，请随时告诉我。\n[你的名字]',
            whyItWorks: '主动提供备选方案，展现责任感。',
          },
        },
        professional: {
          short: {
            subject: '更新任务交付时间',
            message: 'Hi [主管名字]，提前同步一下 [任务] 进度：目前核心部分已完成，因 [具体原因] 需额外排查验证，预计可于 [新时间] 交付。如急需部分结果请随时告知。',
            whyItWorks: '提前预警 + 给出新 ETA，是最标准的职场时间管理话术。',
          },
          email: {
            subject: '项目进度与交付时间调整申请：[任务]',
            message: '[主管名字] 您好：\n\n现向您汇报 [任务] 的最新进展。截至目前，我已完成 [已做部分]。由于在推进过程中遇到 [具体原因]，为确保交付结果准确稳定，申请将最终完成时间调整至 [新时间]。\n\n若需优先提交阶段性成果，请随时回复告知，我将配合调整。\n\n此致\n[你的名字]',
            whyItWorks: '逻辑清晰，兼顾质量说明与应急配合意愿。',
          },
        },
      },
      en: {
        simple: {
          short: {
            subject: 'Time update on [Task]',
            message: 'Hi [Manager Name], I finished [Completed Part] on [Task]. Because of [Reason], I need a bit more time. Is [New Time] okay for finishing it?',
            whyItWorks: 'Reports progress first, gives a factual reason, and proposes a clear new time.',
          },
          email: {
            subject: 'Update: Requesting extra time for [Task]',
            message: 'Hi [Manager Name],\n\nHere is a quick update on [Task]: I have completed [Completed Part]. Due to [Reason], I need a little extra time to check everything carefully. Would [New Time] work for submission?\n\nPlease let me know if you need an earlier partial draft.\n\nThank you,\n[Your Name]',
            whyItWorks: 'Communicates early and offers a partial update if urgent.',
          },
        },
        professional: {
          short: {
            subject: 'Revised ETA for [Task]',
            message: 'Hi [Manager Name], quick heads-up on [Task]: [Completed Part] is done, and I hit [Reason]. To deliver clean results, may I target [New Time]? Happy to share a partial draft sooner if needed.',
            whyItWorks: 'Clear, proactive, and gives your manager predictability.',
          },
          email: {
            subject: 'Timeline Update Request: [Task]',
            message: 'Dear [Manager Name],\n\nI wanted to share an early progress update on [Task]. I have completed [Completed Part], however [Reason] requires additional testing time.\n\nTo ensure quality, I would like to adjust the target completion to [New Time]. If any portion is needed urgently, please let me know and I will prioritize it.\n\nBest regards,\n[Your Name]',
            whyItWorks: 'Professional early communication that protects work quality.',
          },
        },
      },
      ms: {
        simple: {
          short: {
            subject: 'Kemas kini masa [Tugasan]',
            message: 'Hai [Nama Penyelia], saya sudah siapkan [Bahagian Selesai] bagi [Tugasan]. Disebabkan [Sebab], saya perlukan sedikit masa tambahan. Adakah [Masa Baru] sesuai?',
            whyItWorks: 'Melaporkan kemajuan dahulu, memberi sebab berfakta, dan mencadangkan masa baru.',
          },
          email: {
            subject: 'Kemas Kini: Mohon tambahan masa untuk [Tugasan]',
            message: 'Hai [Nama Penyelia],\n\nKemas kini ringkas tentang [Tugasan]: saya telah menyiapkan [Bahagian Selesai]. Disebabkan [Sebab], saya perlukan sedikit masa lagi untuk semakan teliti. Bolehkah saya hantar pada [Masa Baru]?\n\nBeritahu saya jika perlukan draf separa lebih awal.\n\nTerima kasih,\n[Nama Anda]',
            whyItWorks: 'Makluman awal berserta tawaran menghantar bahagian yang sudah siap jika mendesak.',
          },
        },
        professional: {
          short: {
            subject: 'Kemas kini jangkaan siap [Tugasan]',
            message: 'Hai [Nama Penyelia], makluman awal untuk [Tugasan]: [Bahagian Selesai] telah siap, namun [Sebab] memerlukan pengesahan tambahan. Boleh saya sasarkan [Masa Baru]? Saya sedia hantar draf awal jika perlu.',
            whyItWorks: 'Jelas, proaktif, dan memudahkan penyelia merancang jadual pasukan.',
          },
          email: {
            subject: 'Permohonan Pelarasan Garis Masa: [Tugasan]',
            message: 'Salam sejahtera [Nama Penyelia],\n\nSaya ingin berkongsi kemas kini awal bagi [Tugasan]. Setakat ini saya telah menyiapkan [Bahagian Selesai], namun [Sebab] memerlukan masa ujian tambahan.\n\nBagi memastikan kualiti kerja terjaga, saya memohon untuk menetapkan masa siap kepada [Masa Baru]. Jika mana-mana bahagian diperlukan segera, sila maklumkan untuk saya utamakan.\n\nYang benar,\n[Nama Anda]',
            whyItWorks: 'Komunikasi awal yang profesional demi menjaga mutu hasil kerja.',
          },
        },
      },
    },
  },
  {
    id: 'explain_unclear',
    label: {
      zh: '礼貌说明某个指令或需求不清楚',
      en: 'Explain that an instruction is unclear',
      ms: 'Terangkan secara sopan bahawa arahan kurang jelas',
    },
    description: {
      zh: '避免含糊猜测，礼貌说明需要书面或分点补充说明',
      en: 'Politely let someone know a requirement needs clearer wording',
      ms: 'Elakkan meneka dan minta penerangan bertulis atau senarai berstruktur secara sopan',
    },
    templates: {
      zh: {
        simple: {
          short: {
            subject: '需要再确认一下要求',
            message: 'Hi [名字]，刚才关于 [任务] 的说明里，我对「[具体句子]」不太确定意思。你能用更具体的 1、2 点发我吗？这样我能做得更准。',
            whyItWorks: '直接点出具体哪句话不清楚，帮助对方精准补充。',
          },
          email: {
            subject: '关于 [任务] 说明的补充确认',
            message: '[名字] 您好：\n\n谢谢您发送 [任务] 的说明。我在阅读时，对「[具体句子]」这一部分有两种不同的理解，希望确认一下是指 A 还是 B。\n\n如果方便的话，可以用简短文字或分点回复我吗？非常感谢！\n[你的名字]',
            whyItWorks: '给出 A/B 两个理解选项，让对方只需选择其一即可。',
          },
        },
        professional: {
          short: {
            subject: '需求细节澄清',
            message: 'Hi [名字]，在梳理 [任务] 需求时，我对“[具体句子]”存在两种理解路径（A 或 B）。为避免偏差，方便用文字帮我明确一下期望标准吗？谢谢。',
            whyItWorks: '专业且客观地消除需求歧义，防止返工。',
          },
          email: {
            subject: '需求澄清：[任务] 执行标准确认',
            message: '[名字] 您好：\n\n感谢提供 [任务] 的需求背景。在拆解具体实施步骤时，我注意到“[具体句子]”这部分可以有不同理解。\n\n为确保最终产出准确无误，方便请您补充以下两点吗：\n1. 期望实现的具体表现（A 还是 B）？\n2. 是否有参考样本可供对照？\n\n谢谢您的协助！\n\n此致\n[你的名字]',
            whyItWorks: '结构化澄清方式，在软件和 IT 团队非常受欢迎。',
          },
        },
      },
      en: {
        simple: {
          short: {
            subject: 'Clarifying instruction',
            message: 'Hi [Name], in the notes for [Task], I am not sure what "[Phrase]" means. Could you share 1-2 short bullet points so I get it right?',
            whyItWorks: 'Points directly to the unclear phrase without sounding critical.',
          },
          email: {
            subject: 'Clarifying one point on [Task]',
            message: 'Hi [Name],\n\nThank you for the instructions on [Task]. I want to make sure I understand "[Phrase]" accurately—does it mean Option A or Option B?\n\nA quick written reply will help me follow it step by step. Thank you!\n\n[Your Name]',
            whyItWorks: 'Offers two simple choices so the sender can reply fast.',
          },
        },
        professional: {
          short: {
            subject: 'Clarifying requirement on [Task]',
            message: 'Hi [Name], while reviewing [Task], I noticed "[Phrase]" could be interpreted in two ways. Could you clarify in writing whether you prefer Option A or Option B?',
            whyItWorks: 'Constructive, accurate, and prevents wasted effort.',
          },
          email: {
            subject: 'Request for Written Clarification: [Task]',
            message: 'Hi [Name],\n\nThank you for outlining [Task]. Before I begin implementation, I would like to clarify "[Phrase]" to avoid rework:\n1. Should the output follow Option A or Option B?\n2. Is there a sample template you prefer?\n\nThank you for confirming.\n\nBest regards,\n[Your Name]',
            whyItWorks: 'Professional engineering practice that frames clarification as preventing rework.',
          },
        },
      },
      ms: {
        simple: {
          short: {
            subject: 'Penjelasan arahan',
            message: 'Hai [Nama], dalam nota untuk [Tugasan], saya kurang pasti maksud "[Frasa]". Boleh kongsi 1-2 poin ringkas supaya saya buat dengan tepat?',
            whyItWorks: 'Menunjuk terus ke frasa yang kabur tanpa kedengaran mengkritik.',
          },
          email: {
            subject: 'Pengesahan satu perkara pada [Tugasan]',
            message: 'Hai [Nama],\n\nTerima kasih atas arahan untuk [Tugasan]. Saya ingin pastikan saya faham "[Frasa]" dengan tepat—adakah ia bermaksud Pilihan A atau Pilihan B?\n\nBalasan bertulis ringkas amat membantu saya mengikut langkah dengan betul. Terima kasih!\n\n[Nama Anda]',
            whyItWorks: 'Memberi dua pilihan mudah supaya pengirim dapat membalas dengan cepat.',
          },
        },
        professional: {
          short: {
            subject: 'Penjelasan keperluan [Tugasan]',
            message: 'Hai [Nama], semasa menyemak [Tugasan], saya perasan "[Frasa]" boleh difahami dalam dua cara. Boleh sahkan secara bertulis sama ada anda mahukan Pilihan A atau Pilihan B?',
            whyItWorks: 'Membina, tepat, dan mengelakkan kerja berulang.',
          },
          email: {
            subject: 'Permohonan Penjelasan Bertulis: [Tugasan]',
            message: 'Salam sejahtera [Nama],\n\nTerima kasih kerana menggariskan [Tugasan]. Sebelum pelaksanaan dimulakan, saya ingin mengesahkan "[Frasa]" bagi mengelakkan kesilapan:\n1. Adakah hasil kerja perlu mengikut Pilihan A atau Pilihan B?\n2. Adakah contoh templat rujukan yang disarankan?\n\nTerima kasih atas pengesahan anda.\n\nYang benar,\n[Nama Anda]',
            whyItWorks: 'Amalan kejuruteraan profesional untuk mengelakkan kerja semula.',
          },
        },
      },
    },
  },
  {
    id: 'ask_feedback',
    label: {
      zh: '完成工作后主动请求反馈',
      en: 'Ask for feedback on completed work',
      ms: 'Minta maklum balas selepas menyiapkan kerja',
    },
    description: {
      zh: '做完任务后礼貌询问结果是否符合要求、是否有需要修改的地方',
      en: 'Politely check if completed work meets expectations or needs edits',
      ms: 'Sahkan secara sopan sama ada hasil kerja menepati jangkaan atau perlukan pindaan',
    },
    templates: {
      zh: {
        simple: {
          short: {
            subject: '已完成任务请查收',
            message: 'Hi [主管/同事名字]，我已完成 [任务]，结果放在 [位置/链接]。请您有空时看看，有没有需要修改或补充的地方？谢谢！',
            whyItWorks: '附上成果位置并主动问具体需要改哪里，反馈会更明确。',
          },
          email: {
            subject: '已完成：[任务] 汇报与反馈确认',
            message: '[主管/同事名字] 您好：\n\n我已经完成 [任务]，相关文件/代码已放在 [位置/链接]。\n\n方便时请帮忙审阅一下，告诉我哪里做得好、或者有哪些地方需要按要求微调。谢谢您！\n[你的名字]',
            whyItWorks: '主动邀请具体修改意见，避免模糊等待。',
          },
        },
        professional: {
          short: {
            subject: '交付同步与反馈请求',
            message: 'Hi [名字]，[任务] 已按要求完成并提交至 [位置/链接]。欢迎您在方便时给出具体修改或优化建议，谢谢！',
            whyItWorks: '简洁规范，方便团队记录与评审。',
          },
          email: {
            subject: '成果提交与审阅请求：[任务]',
            message: '[名字] 您好：\n\n我已完成 [任务] 的全部步骤，产出已更新至 [位置/链接]，简要说明如下：\n- 已完成内容：[简要列出]\n- 自检结果：[已核对通过]\n\n请您审阅并反馈是否还有需要补充或调整之处，我将及时跟进。\n\n此致\n[你的名字]',
            whyItWorks: '附上自检结果，体现高度可靠性。',
          },
        },
      },
      en: {
        simple: {
          short: {
            subject: 'Finished [Task]',
            message: 'Hi [Name], I finished [Task] and shared it here: [Link/Location]. Could you let me know if anything needs to be changed? Thank you!',
            whyItWorks: 'Includes the exact link and invites clear feedback.',
          },
          email: {
            subject: 'Completed: [Task] — Ready for Review',
            message: 'Hi [Name],\n\nI have finished [Task]. You can view it here: [Link/Location].\n\nWhen you have a moment, could you let me know if it looks good or if any part needs edits?\n\nThank you,\n[Your Name]',
            whyItWorks: 'Clear, polite, and easy to respond to.',
          },
        },
        professional: {
          short: {
            subject: '[Task] ready for review',
            message: 'Hi [Name], [Task] is now complete and available at [Link/Location]. Please share any specific edits or feedback when convenient.',
            whyItWorks: 'Concise and action-oriented for daily team workflows.',
          },
          email: {
            subject: 'For Review: Completed [Task]',
            message: 'Dear [Name],\n\nI have completed [Task] and uploaded the results to [Link/Location]. Summary of what was done:\n- Completed items: [Brief note]\n- Self-check: Verified against requirements\n\nPlease let me know if any revisions are needed.\n\nBest regards,\n[Your Name]',
            whyItWorks: 'Demonstrates thorough verification and openness to clear feedback.',
          },
        },
      },
      ms: {
        simple: {
          short: {
            subject: 'Siap: [Tugasan]',
            message: 'Hai [Nama], saya telah menyiapkan [Tugasan] dan kongsikan di [Pautan/Lokasi]. Boleh maklumkan jika ada bahagian yang perlu diubah? Terima kasih!',
            whyItWorks: 'Menyertakan pautan terus dan menjemput maklum balas yang jelas.',
          },
          email: {
            subject: 'Selesai: [Tugasan] — Sedia untuk Semakan',
            message: 'Hai [Nama],\n\nSaya telah menyiapkan [Tugasan]. Anda boleh semak hasilnya di sini: [Pautan/Lokasi].\n\nApabila berkelapangan, sila maklumkan jika semuanya baik atau perlukan sebarang pindaan.\n\nTerima kasih,\n[Nama Anda]',
            whyItWorks: 'Jelas, sopan, dan mudah untuk dibalas.',
          },
        },
        professional: {
          short: {
            subject: '[Tugasan] sedia disemak',
            message: 'Hai [Nama], [Tugasan] telah siap sepenuhnya di [Pautan/Lokasi]. Sila kongsikan sebarang cadangan pindaan apabila sesuai.',
            whyItWorks: 'Ringkas dan berfokus tindakan untuk aliran kerja harian.',
          },
          email: {
            subject: 'Untuk Semakan: [Tugasan] Selesai',
            message: 'Salam sejahtera [Nama],\n\nSaya telah melengkapkan [Tugasan] dan memuat naik hasilnya ke [Pautan/Lokasi]. Ringkasan kerja:\n- Perkara disiapkan: [Nota ringkas]\n- Semakan kendiri: Disahkan mengikut keperluan\n\nSila maklumkan sekiranya terdapat sebarang pembetulan yang diperlukan.\n\nYang benar,\n[Nama Anda]',
            whyItWorks: 'Menunjukkan semakan teliti dan keterbukaan terhadap maklum balas.',
          },
        },
      },
    },
  },
];

export interface WorkplaceScenarioItem {
  id: string;
  title: { zh: string; en: string; ms: string };
  situation: { zh: string; en: string; ms: string };
  options: Array<{
    id: string;
    label: { zh: string; en: string; ms: string };
    feedback: Record<Language, WorkplaceSimFeedback>;
  }>;
}

export const WORKPLACE_SIM_SCENARIOS: WorkplaceScenarioItem[] = [
  {
    id: 'sim_unfamiliar',
    title: {
      zh: '场景 1：主管交给你一个不熟悉的任务',
      en: 'Scenario 1: Supervisor gives an unfamiliar task',
      ms: 'Situasi 1: Penyelia memberi tugasan yang belum pernah anda buat',
    },
    situation: {
      zh: '你的技术主管在聊天软件上发来消息：“下午帮我把测试服务器的旧日志归档清理一下，顺便导出本周报错汇总。”你以前从未操作过这个归档脚本。',
      en: 'Your supervisor messages you: "Please archive old logs on the staging server this afternoon and export a weekly error summary." You have never run this archive script before.',
      ms: 'Penyelia anda menghantar mesej: "Tolong arkibkan log lama pada pelayan ujian petang ini dan eksport ringkasan ralat mingguan." Anda belum pernah menjalankan skrip arkib tersebut sebelum ini.',
    },
    options: [
      {
        id: 'opt_a',
        label: {
          zh: '先看团队文档 5 分钟，然后礼貌问主管确认文档链接或第一步怎么操作',
          en: 'Check team docs for 5 minutes, then politely ask for the runbook or step 1 confirmation',
          ms: 'Semak dokumen pasukan selama 5 minit, kemudian tanya penyelia pautan panduan atau langkah 1 secara sopan',
        },
        feedback: {
          zh: {
            validationNote: '这是非常稳妥且受欢迎的做法。你既展示了自主查找的主动性，又在动手前确保操作安全。',
            practicalEffects: '主管通常会发给你文档链接或安全提示，避免误删服务器日志。',
            suggestedPhrase: '“收到！这是我第一次操作归档脚本，我先查看一下 Wiki，如果找不到对应步骤我再发消息向您确认安全参数。”',
            nextSteps: ['搜索团队知识库关键词 "archive logs"', '在执行删除前先确认备份路径'],
          },
          en: {
            validationNote: 'This is a calm and reliable approach. Checking docs briefly first while confirming server safety protects production/staging data.',
            practicalEffects: 'Your supervisor will likely appreciate your caution and share the exact runbook.',
            suggestedPhrase: '"Got it! Since this is my first time running the archive script, I will check our Wiki first and confirm the exact command before running it."',
            nextSteps: ['Search team docs for "log archive"', 'Verify dry-run or backup flags before deleting anything'],
          },
          ms: {
            validationNote: 'Ini pendekatan yang tenang dan sangat baik. Anda menunjukkan inisiatif menyemak nota dahulu sambil memastikan keselamatan pelayan.',
            practicalEffects: 'Penyelia akan menghargai ketelitian anda dan terus berkongsi panduan (runbook) yang tepat.',
            suggestedPhrase: '"Baik! Memandangkan ini kali pertama saya jalankan skrip arkib, saya akan semak Wiki dahulu dan sahkan arahan tepat sebelum melaksanakannya."',
            nextSteps: ['Cari kata kunci "log archive" dalam dokumen pasukan', 'Pastikan ada mod dry-run atau sandaran sebelum memadam fail'],
          },
        },
      },
      {
        id: 'opt_b',
        label: {
          zh: '直接发文字回复，请主管发一份文字版简短操作清单并确认截止时间',
          en: 'Reply in writing asking for a short step checklist and confirmation of the deadline',
          ms: 'Balas secara bertulis memohon senarai semak langkah ringkas dan pengesahan masa akhir',
        },
        feedback: {
          zh: {
            validationNote: '通过书面确认需求是一种非常清晰且专业的沟通方式，没有任何问题。',
            practicalEffects: '你会获得一份有明确边界的步骤与时间线，减少猜测焦虑。',
            suggestedPhrase: '“好的，请问有现成的操作命令清单吗？另外汇总表格希望在今天几点前发给您？”',
            nextSteps: ['把收到的步骤放进今日清单逐条勾选', '导出后附带简单说明再发送'],
          },
          en: {
            validationNote: 'Asking directly in writing is completely valid and avoids misunderstandings.',
            practicalEffects: 'You get concrete written instructions and a clear deadline to plan your afternoon.',
            suggestedPhrase: '"Sure—could you share the standard command or checklist for this, and let me know what time you need the summary?"',
            nextSteps: ['Break the reply into a mini checklist', 'Send a quick confirmation once finished'],
          },
          ms: {
            validationNote: 'Bertanya secara bertulis ialah cara komunikasi yang jelas, profesional, dan mengelakkan salah faham.',
            practicalEffects: 'Anda akan mendapat langkah bertulis dan masa akhir yang pasti untuk merancang kerja.',
            suggestedPhrase: '"Baik, boleh kongsikan senarai arahan piawai untuk tugas ini, dan pukul berapa ringkasan diperlukan?"',
            nextSteps: ['Masukkan langkah yang diterima ke dalam Senarai Semak Harian', 'Hantar pengesahan ringkas apabila siap'],
          },
        },
      },
      {
        id: 'opt_c',
        label: {
          zh: '不敢问，自己凭猜测在服务器上直接尝试删除旧文件',
          en: 'Stay silent and guess which files to delete on the server',
          ms: 'Berdiam diri dan meneka fail mana yang perlu dipadam pada pelayan',
        },
        feedback: {
          zh: {
            validationNote: '担心打扰别人是很常见的感受，不过在 IT 服务器操作中，凭猜测删文件风险较高。',
            practicalEffects: '可能会误删还在使用的日志或遗漏导出格式要求，反而需要更多补救时间。',
            suggestedPhrase: '可以改用简单的一句话确认：“为了避免误删重要日志，想先确认一下需要保留多少天的文件？”',
            nextSteps: ['记住：技术操作不确定时，提前问一句永远是专业做法', '使用「职场沟通助手」复制确认模板'],
          },
          en: {
            validationNote: 'Wanting to solve things independently is understandable, though guessing on shared servers carries high risk.',
            practicalEffects: 'Important logs might be removed accidentally, creating extra rework.',
            suggestedPhrase: 'Try this safe alternative: "Just to be safe before I touch the server, how many days of logs should we keep?"',
            nextSteps: ['Remember: asking before modifying server files is good engineering', 'Use the Communication Helper if phrasing feels hard'],
          },
          ms: {
            validationNote: 'Keinginan menyelesaikan kerja sendiri memang biasa, namun meneka di pelayan syarikat berisiko tinggi.',
            practicalEffects: 'Log penting mungkin terpadam tanpa sengaja dan memerlukan kerja pemulihan tambahan.',
            suggestedPhrase: 'Cuba ayat selamat ini: "Untuk keselamatan sebelum saya sentuh pelayan, berapa hari log yang perlu kita simpan?"',
            nextSteps: ['Ingat: bertanya sebelum ubah fail pelayan ialah amalan kejuruteraan yang baik', 'Gunakan Pembantu Komunikasi jika sukar menyusun ayat'],
          },
        },
      },
    ],
  },
  {
    id: 'sim_broken_tool',
    title: {
      zh: '场景 2：电脑或工作软件突然无法正常运行',
      en: 'Scenario 2: Computer or work tool stops working',
      ms: 'Situasi 2: Komputer atau perisian kerja tiba-tiba gagal berfungsi',
    },
    situation: {
      zh: '早上准备开始写代码/测试时，公司 VPN 突然一直报错断开，导致你无法访问内网测试环境。',
      en: 'In the morning, your company VPN suddenly fails to connect, blocking you from accessing the internal test environment.',
      ms: 'Pada waktu pagi, VPN syarikat tiba-tiba gagal disambungkan, menyebabkan anda tidak dapat mengakses persekitaran ujian dalaman.',
    },
    options: [
      {
        id: 'opt_a',
        label: {
          zh: '先截屏保存报错信息，尝试重启一次软件，若仍失败就按模板发工单并同步主管',
          en: 'Screenshot the error, try one restart, then log an IT ticket and inform your manager',
          ms: 'Ambil tangkapan skrin ralat, cuba mulakan semula sekali, kemudian hantar tiket IT dan maklumkan penyelia',
        },
        feedback: {
          zh: {
            validationNote: '非常条理清晰！先留存证据、简单自查一次，然后同时告知 IT 与主管，让人知道你并没有闲着。',
            practicalEffects: 'IT 支持能立刻拿到报错截图加快处理，主管也能安排你先做不依赖内网的本地任务。',
            suggestedPhrase: '“Hi 主管，我的 VPN 今早报错无法连上测试环境，我已截图并提交 IT 工单（#编号）。等待恢复期间我先整理本地文档。”',
            nextSteps: ['记录下工单编号', '列出 1-2 个无需联网也能做的备选任务'],
          },
          en: {
            validationNote: 'Great structured response! Saving the error first and informing both IT and your manager keeps everyone aligned.',
            practicalEffects: 'IT gets exact error info right away, and your manager sees your proactive plan.',
            suggestedPhrase: '"Hi [Manager], my VPN is showing an error this morning so I cannot reach staging yet. I logged IT ticket #123 with a screenshot and will work on offline docs while waiting."',
            nextSteps: ['Keep a copy of the ticket ID', 'Switch to an offline task calmly while waiting'],
          },
          ms: {
            validationNote: 'Tindakan yang sangat teratur! Menyimpan bukti ralat dahulu serta memaklumkan IT dan penyelia memastikan semua pihak maklum.',
            practicalEffects: 'Pasukan IT terus mendapat maklumat ralat, manakala penyelia nampak pelan kerja alternatif anda.',
            suggestedPhrase: '"Hai [Penyelia], VPN saya memaparkan ralat pagi ini jadi saya belum dapat akses portal ujian. Saya sudah hantar tiket IT #123 bersama tangkapan skrin dan akan kemas dokumen luar talian sementara menunggu."',
            nextSteps: ['Simpan nombor tiket IT', 'Teruskan tugas luar talian yang tidak memerlukan VPN dengan tenang'],
          },
        },
      },
      {
        id: 'opt_b',
        label: {
          zh: '直接去问平时帮过你的一位 IT 同事，把报错截图发给他问怎么处理',
          en: 'Message a helpful IT teammate directly with the error screenshot to ask where to report it',
          ms: 'Mesej rakan IT yang ramah dengan tangkapan skrin ralat untuk bertanya saluran laporan yang betul',
        },
        feedback: {
          zh: {
            validationNote: '直接文字发截图给熟悉的同事同样可行，尤其是刚入职还不熟悉工单入口时。',
            practicalEffects: '同事可能会帮你排查，或者告诉你正确的报修频道链接。',
            suggestedPhrase: '“Hi [同事]，我的 VPN 连不上（如图）。请问这种问题应该去哪里提报修工单呢？”',
            nextSteps: ['记下以后正式提交工单的网址', '同步让主管知道你在等待网络恢复'],
          },
          en: {
            validationNote: 'Asking a trusted colleague with a screenshot is also valid, especially if you are still learning the helpdesk process.',
            practicalEffects: 'They can either share a quick fix or point you to the official ticket form.',
            suggestedPhrase: '"Hi [Name], my VPN is showing this error (attached). Where is the best place to submit a ticket for this?"',
            nextSteps: ['Bookmark the IT helpdesk URL for next time', 'Let your supervisor know you are blocked on VPN'],
          },
          ms: {
            validationNote: 'Bertanya terus kepada rakan sekerja yang dipercayai bersama tangkapan skrin juga sesuai, terutama jika anda masih baharu.',
            practicalEffects: 'Mereka boleh membantu menyelesaikan ralat atau memberikan pautan borang tiket rasmi.',
            suggestedPhrase: '"Hai [Nama], VPN saya keluar ralat ini (gambar dilampirkan). Di manakah saluran terbaik untuk saya hantar tiket bantuan?"',
            nextSteps: ['Simpan pautan helpdesk IT untuk kegunaan akan datang', 'Maklumkan penyelia bahawa akses VPN sedang disemak'],
          },
        },
      },
    ],
  },
  {
    id: 'sim_colleague_help',
    title: {
      zh: '场景 3：你正在专心赶任务时，同事来请求帮忙',
      en: 'Scenario 3: A colleague asks for help while you are busy',
      ms: 'Situasi 3: Rakan sekerja meminta bantuan ketika anda sedang fokus',
    },
    situation: {
      zh: '你正在专注排查一个即将到期的 Bug，这时旁边的同事发消息说：“有空吗？帮我看看我的本地数据库为什么连不上？”',
      en: 'You are deeply focused on an urgent bug due in 1 hour when a colleague messages: "Hey, got a minute to help me check why my local database won’t connect?"',
      ms: 'Anda sedang fokus menyelesaikan pepijat penting yang perlu dihantar dalam 1 jam apabila rakan sekerja mesej: "Ada masa sebentar? Tolong semak kenapa pangkalan data tempatan saya tidak boleh sambung?"',
    },
    options: [
      {
        id: 'opt_a',
        label: {
          zh: '礼貌告知你正在处理有时限的任务，并明确告诉对方你几点后有空帮忙',
          en: 'Politely state you are finishing a time-sensitive task and offer an exact time you will be free',
          ms: 'Maklumkan secara sopan anda sedang menyiapkan tugas penting dan beri masa tepat bila anda lapang',
        },
        feedback: {
          zh: {
            validationNote: '非常棒的边界感与可预测沟通！既保护了你当前的专注状态，又给了对方明确的预期时间。',
            practicalEffects: '同事通常会回复“好的没问题，到时候联系”，不会产生误解。',
            suggestedPhrase: '“Hi [同事]，我现在正在收尾一个 1 小时后要交的 Bug 修复。大概下午 3:30 后我有空，那时我发消息一起帮你看可以吗？”',
            nextSteps: ['在日历或清单记下 3:30 回复同事', '先继续专心完成手头紧急任务'],
          },
          en: {
            validationNote: 'Healthy boundary setting! Giving a clear time window lets you protect your focus without sounding unhelpful.',
            practicalEffects: 'Your teammate knows when to expect help and can either wait or ask someone else.',
            suggestedPhrase: '"Hi [Name], I am finishing an urgent bug due in an hour. Can I message you around 3:30 PM to take a look together?"',
            nextSteps: ['Add a reminder for 3:30 PM', 'Finish your current focus block calmly'],
          },
          ms: {
            validationNote: 'Penetapan sempadan kerja yang sihat! Memberi masa tepat melindungi fokus anda tanpa kedengaran enggan membantu.',
            practicalEffects: 'Rakan anda tahu bila bantuan akan tiba dan tidak berlaku salah faham.',
            suggestedPhrase: '"Hai [Nama], saya sedang menyiapkan pembaikan pepijat yang perlu dihantar dalam satu jam. Boleh saya mesej anda sekitar 3:30 petang untuk semak bersama?"',
            nextSteps: ['Catat peringatan pada jam 3:30 petang', 'Siapkan blok fokus semasa dengan tenang'],
          },
        },
      },
      {
        id: 'opt_b',
        label: {
          zh: '发一句话告诉对方先看哪个文档，并说明稍后有空再一起看',
          en: 'Share one helpful doc link right now and offer to follow up after finishing your task',
          ms: 'Kongsi satu pautan panduan dahulu dan tawarkan untuk susulan selepas tugasan anda siap',
        },
        feedback: {
          zh: {
            validationNote: '同样是非常贴心且高效的沟通方式，不打断你的主线工作，也能帮对方先自查。',
            practicalEffects: '很多时候同事看完那篇配置文档就自己解决了。',
            suggestedPhrase: '“我手头任务大概 4 点完成，你方便先对比一下这份 DB 配置指南吗？如果 4 点还没解决我再来帮你看。”',
            nextSteps: ['发完消息后安心回到当前任务', '完成后再询问是否已解决'],
          },
          en: {
            validationNote: 'A thoughtful, async-friendly style! Giving a quick pointer lets them troubleshoot while you stay on track.',
            practicalEffects: 'Often they resolve it on their own before your follow-up time.',
            suggestedPhrase: '"I am wrapped up in a deadline until 4 PM, but here is the DB setup guide—if it is still stuck at 4, message me and I will help."',
            nextSteps: ['Return smoothly to your urgent task', 'Check in at 4 PM if needed'],
          },
          ms: {
            validationNote: 'Cara yang sangat bertimbang rasa dan cekap tanpa mengganggu aliran kerja utama anda.',
            practicalEffects: 'Selalunya rakan anda dapat menyelesaikannya sendiri selepas menyemak panduan itu.',
            suggestedPhrase: '"Tugasan saya selesai sekitar jam 4 petang, sementara itu boleh cuba semak panduan DB ini dahulu? Jika masih sangkut jam 4, mesej saya ya."',
            nextSteps: ['Kembali fokus pada tugasan segera anda', 'Susul semula pada jam 4 petang jika perlu'],
          },
        },
      },
    ],
  },
  {
    id: 'sim_meeting_change',
    title: {
      zh: '场景 4：原定会议时间突然临时更改',
      en: 'Scenario 4: Meeting schedule changes unexpectedly',
      ms: 'Situasi 4: Jadual mesyuarat berubah secara tiba-tiba',
    },
    situation: {
      zh: '原本安排在下午 2 点的项目对焦会，在 1:45 突然收到通知改成了明天上午 10 点，或者提前到 10 分钟后开始。',
      en: 'Your 2:00 PM sprint sync suddenly gets moved at 1:45 PM—either pushed to tomorrow morning or moved up by 10 minutes.',
      ms: 'Mesyuarat penyelarasan jam 2:00 petang tiba-tiba ditukar pada 1:45 petang—sama ada ditunda ke esok pagi atau diawalkan dalam 10 minit.',
    },
    options: [
      {
        id: 'opt_a',
        label: {
          zh: '先深呼吸接受日程变动，确认新时间是否与你的任务冲突，必要时文字回复确认',
          en: 'Take a breath, check your calendar for conflicts, and confirm the new time in writing',
          ms: 'Tarik nafas, semak kalendar untuk sebarang pertindihan, dan sahkan masa baru secara bertulis',
        },
        feedback: {
          zh: {
            validationNote: '临时变动让人感到不适是很正常的。用简短文字确认时间和会议议程，能迅速帮你找回掌控感。',
            practicalEffects: '你可以马上重新规划接下来 1 小时的专注工作。',
            suggestedPhrase: '“收到时间调整为 [新时间]。我已更新日历，届时会提前把我的进度要点发在文字区。”',
            nextSteps: ['更新自己的待办清单顺序', '如果改成 10 分钟后且你还没准备好，可直接说明“需要 5 分钟整理笔记后加入”'],
          },
          en: {
            validationNote: 'Sudden schedule changes can feel jarring. Confirming the new time and agenda in writing restores predictability.',
            practicalEffects: 'You can reorganize your next focus block immediately without guessing.',
            suggestedPhrase: '"Got the schedule update for [New Time]. I have updated my calendar and will share my written notes ahead of the call."',
            nextSteps: ['Adjust your afternoon checklist', 'If moved earlier and you need prep time, ask for 5 minutes to gather your notes'],
          },
          ms: {
            validationNote: 'Perubahan jadual mengejut memang boleh membuatkan kita rasa terganggu. Mengesahkan masa baru secara bertulis mengembalikan kejelasan.',
            practicalEffects: 'Anda boleh menyusun semula blok fokus seterusnya dengan segera tanpa meneka.',
            suggestedPhrase: '"Terima makluman pertukaran masa ke [Masa Baru]. Saya telah kemas kini kalendar dan akan kongsikan nota ringkas sebelum panggilan."',
            nextSteps: ['Susun semula senarai semak petang anda', 'Jika diawalkan dan anda perlukan persediaan, minta 5 minit untuk kumpul nota'],
          },
        },
      },
    ],
  },
  {
    id: 'sim_multi_tasks',
    title: {
      zh: '场景 5：同时收到多项工作任务，不知先做哪一个',
      en: 'Scenario 5: Multiple tasks arrive at once',
      ms: 'Situasi 5: Menerima beberapa tugasan serentak',
    },
    situation: {
      zh: '上午 10 点，测试同事发来一个 Bug，主管又布置了一份数据核对，同时还有一个常规巡检任务。同时面对三件事让你觉得脑子有点过载。',
      en: 'At 10:00 AM, a tester flags a bug, your manager assigns a data check, and your daily audit is still pending. Seeing all three at once feels overwhelming.',
      ms: 'Pada jam 10:00 pagi, rakan penguji melaporkan satu pepijat, penyelia memberi semakan data, dan audit harian belum siap. Melihat ketiga-tiganya serentak terasa membebankan.',
    },
    options: [
      {
        id: 'opt_a',
        label: {
          zh: '先全部写到清单上，只问主管一句“请问这 3 件事我先做哪一件？”然后一次只做一件',
          en: 'Write all 3 on your list, ask your supervisor which is #1 priority, and work one at a time',
          ms: 'Catat ketiga-tiganya dalam senarai, tanya penyelia mana keutamaan #1, dan buat satu demi satu',
        },
        feedback: {
          zh: {
            validationNote: '这是应对信息过载最有效的方法！把选择优先级的压力转化为清晰的一次性确认。',
            practicalEffects: '主管会帮你排出 1-2-3 顺序，你只需要安静地从第一件开始做。',
            suggestedPhrase: '“Hi [主管]，我目前手头有 A（数据核对）、B（Bug排查）和 C（每日巡检）。为了按最需要顺序推进，请问我今天优先做哪一项？”',
            nextSteps: ['使用「每日职场清单」记录 3 项并标记高/中/低优先级', '做完第一件前先屏蔽无关弹窗'],
          },
          en: {
            validationNote: 'Excellent anti-overload strategy! Putting tasks on paper and confirming priority #1 removes guesswork.',
            practicalEffects: 'Your supervisor ranks 1-2-3 clearly so you can focus calmly on just one task.',
            suggestedPhrase: '"Hi [Manager], I currently have A (data check), B (bug triage), and C (daily audit). Which one should I prioritize first today?"',
            nextSteps: ['Log all 3 in your Daily Workplace Checklist', 'Focus on #1 before looking at #2'],
          },
          ms: {
            validationNote: 'Strategi anti-beban yang sangat berkesan! Menulis tugasan dan mengesahkan keutamaan #1 menghapuskan kekeliruan.',
            practicalEffects: 'Penyelia akan menyusun urutan 1-2-3 supaya anda dapat fokus pada satu tugasan sahaja dengan tenang.',
            suggestedPhrase: '"Hai [Penyelia], buat masa ini saya ada A (semakan data), B (semakan pepijat), dan C (audit harian). Yang manakah patut saya utamakan dahulu hari ini?"',
            nextSteps: ['Rekodkan ketiga-tiganya dalam Senarai Semak Harian', 'Fokus menyiapkan #1 sebelum membuka #2'],
          },
        },
      },
    ],
  },
  {
    id: 'sim_unclear_ticket',
    title: {
      zh: '场景 6：收到的工单或技术需求描述含糊不清',
      en: 'Scenario 6: An instruction or ticket feels unclear',
      ms: 'Situasi 6: Tiket atau keperluan teknikal kurang jelas',
    },
    situation: {
      zh: '你打开新分配给你的工单，里面只有一句话：“页面登录有时会卡住，帮忙优化一下体验。”没有写清是哪个页面、什么浏览器、还是报错代码。',
      en: 'You open a new ticket assigned to you and it only says: "Login screen feels stuck sometimes, please optimize." There are no repro steps, browser info, or error logs.',
      ms: 'Anda membuka tiket baharu yang ditugaskan dan isinya cuma satu ayat: "Skrin log masuk kadangkala tersangkut, tolong baiki." Tiada langkah ulangan, nama pelayar, atau kod ralat.',
    },
    options: [
      {
        id: 'opt_a',
        label: {
          zh: '在工单下面用 1、2、3 礼貌留言询问复现步骤、环境信息与期望表现',
          en: 'Comment politely on the ticket with 3 short questions: steps, environment, and expected result',
          ms: 'Tinggalkan komen sopan pada tiket dengan 3 soalan ringkas: langkah, pelayar/peranti, dan hasil jangkaan',
        },
        feedback: {
          zh: {
            validationNote: '非常标准的工程排查沟通！需求模糊时直接问清楚复现条件，能省去大量无效排查。',
            practicalEffects: '提单人会补充截图或账号信息，工单会变得具体可执行。',
            suggestedPhrase: '“您好，为了准确排查登录卡顿问题，方便补充一下：1) 使用的浏览器或设备；2) 发生时的具体操作步骤；3) 是否有控制台报错截图？”',
            nextSteps: ['提问后把工单状态改为等待反馈（如团队有此流程）', '在等待回复期间先处理下一个明确的任务'],
          },
          en: {
            validationNote: 'Classic, effective IT practice! Asking for concrete repro details turns vague complaints into solvable tasks.',
            practicalEffects: 'The reporter provides logs or browser details so you know exactly what to test.',
            suggestedPhrase: '"Hi, to investigate this cleanly, could you share: 1) browser/device used, 2) steps right before it froze, and 3) any error screenshot?"',
            nextSteps: ['Note the ticket as awaiting info', 'Move calmly to another clear ticket while waiting'],
          },
          ms: {
            validationNote: 'Amalan kejuruteraan IT yang tepat! Meminta langkah ulangan menukar aduan kabur kepada tugasan yang boleh diselesaikan.',
            practicalEffects: 'Pelapor akan memberi maklumat pelayar atau tangkapan skrin supaya anda tahu apa yang perlu diuji.',
            suggestedPhrase: '"Hai, untuk menyiasat isu ini dengan tepat, boleh kongsikan: 1) pelayar atau peranti digunakan, 2) langkah sebelum ia tersangkut, dan 3) tangkapan skrin ralat jika ada?"',
            nextSteps: ['Tandakan tiket sebagai menunggu maklumat', 'Teruskan tiket lain yang lebih jelas sementara menunggu balasan'],
          },
        },
      },
    ],
  },
];

export const STARTER_CHECKLIST_TASKS: Record<Language, ChecklistTask[]> = {
  zh: [
    {
      id: 'chk-1',
      title: '检查工作邮箱与团队待办工单',
      priority: 'high',
      done: false,
      createdAt: '09:00',
      subSteps: [
        { id: 'chk-1-a', text: '打开邮箱查看主管或同事昨晚发来的新消息', done: false },
        { id: 'chk-1-b', text: '把今天需要处理的两件事记在清单上', done: false },
      ],
    },
    {
      id: 'chk-2',
      title: '完成当前 IT 任务的第一个小步骤',
      priority: 'medium',
      done: false,
      createdAt: '10:00',
      subSteps: [
        { id: 'chk-2-a', text: '打开相关代码仓库或操作手册（Runbook）', done: false },
        { id: 'chk-2-b', text: '如有不清楚的细节，先发一条简短确认消息', done: false },
      ],
    },
  ],
  en: [
    {
      id: 'chk-1',
      title: 'Check work email and assigned tickets',
      priority: 'high',
      done: false,
      createdAt: '09:00',
      subSteps: [
        { id: 'chk-1-a', text: 'Read unread messages from supervisor or team lead', done: false },
        { id: 'chk-1-b', text: 'Note top 1-2 priorities for today', done: false },
      ],
    },
    {
      id: 'chk-2',
      title: 'Complete step 1 of today’s main IT task',
      priority: 'medium',
      done: false,
      createdAt: '10:00',
      subSteps: [
        { id: 'chk-2-a', text: 'Open project folder or team runbook', done: false },
        { id: 'chk-2-b', text: 'Send a short clarification message if anything is unclear', done: false },
      ],
    },
  ],
  ms: [
    {
      id: 'chk-1',
      title: 'Semak e-mel kerja dan tiket tugasan pasukan',
      priority: 'high',
      done: false,
      createdAt: '09:00',
      subSteps: [
        { id: 'chk-1-a', text: 'Baca mesej belum dibaca daripada penyelia atau ketua pasukan', done: false },
        { id: 'chk-1-b', text: 'Catat 1-2 keutamaan utama untuk hari ini', done: false },
      ],
    },
    {
      id: 'chk-2',
      title: 'Siapkan langkah pertama tugasan IT utama hari ini',
      priority: 'medium',
      done: false,
      createdAt: '10:00',
      subSteps: [
        { id: 'chk-2-a', text: 'Buka folder projek atau buku panduan (runbook) pasukan', done: false },
        { id: 'chk-2-b', text: 'Hantar mesej pengesahan ringkas jika ada bahagian yang kurang jelas', done: false },
      ],
    },
  ],
};
