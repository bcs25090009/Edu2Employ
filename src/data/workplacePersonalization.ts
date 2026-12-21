import { IT_ROLES, tr } from '../i18n';
import {
  ITRoleId,
  Language,
  LocalizedCommScenarioItem,
  LocalizedSimScenarioItem,
  ResumeIndustryId,
  SavedJobPrepProfile,
} from '../types';
import {
  cleanExtractedList,
  isGeneralGuidanceProfile,
  isValidJobPrepProfile,
} from '../utils/jobPrepUtils';
import { WORKPLACE_COMM_SCENARIOS, WORKPLACE_SIM_SCENARIOS } from './marf3Data';
import { inferIndustryFromJobTitle, isResumeTechRole, RESUME_INDUSTRIES } from './resumeIndustries';

export interface ResolvedWorkplaceJobContext {
  hasJobPrep: boolean;
  isGeneralGuidance: boolean;
  hasRawDescription: boolean;
  jobTitle: string;
  companyName?: string;
  industryId: ResumeIndustryId;
  industryLabel: string;
  isTechRole: boolean;
  responsibilities: string[];
  technicalSkills: string[];
  softSkills: string[];
  tools: string[];
  employerExpectations: string[];
  rawDescriptionSnippet: string;
}

const INDUSTRY_LABELS: Record<ResumeIndustryId, Record<Language, string>> = Object.fromEntries(
  RESUME_INDUSTRIES.map((entry) => [entry.id, entry.label]),
) as Record<ResumeIndustryId, Record<Language, string>>;

function inferWorkplaceIndustry(
  jobTitle: string,
  skillsAndTools: string[],
  rawDescription: string,
): ResumeIndustryId {
  const titleLower = jobTitle.toLowerCase().trim();
  const titleInferred = inferIndustryFromJobTitle(titleLower);
  if (titleInferred !== 'other') {
    return titleInferred;
  }

  // Fallback check on skills/tools/description if title is slightly unconventional
  const combined = `${titleLower} ${skillsAndTools.join(' ')} ${rawDescription.slice(0, 600)}`.toLowerCase();
  if (/\b(espresso|latte|coffee|barista|cafe|kitchen|food safety|beverage|bakery|menu)\b/.test(combined)) {
    return 'food_beverage';
  }
  if (/\b(pos|cash register|retail|merchandise|store floor|shopper|sales floor|fitting room)\b/.test(combined)) {
    return 'retail';
  }
  if (/\b(filing|spreadsheet|scheduling|minutes|photocopy|office admin|invoice|clerical)\b/.test(combined)) {
    return 'administration';
  }
  if (
    /\b(software developer|web developer|typescript|javascript|python|react|node\.js|git|pull request|unit test|rest api|bug report|sql)\b/.test(
      combined,
    )
  ) {
    return 'it';
  }
  return 'other';
}

export function resolveWorkplaceJobContext(
  jobPrepProfile: SavedJobPrepProfile | null | undefined,
  fallbackTargetRole: ITRoleId,
  language: Language,
): ResolvedWorkplaceJobContext {
  const valid = isValidJobPrepProfile(jobPrepProfile) ? jobPrepProfile : null;

  if (!valid) {
    const roleLabel = IT_ROLES.find((r) => r.id === fallbackTargetRole)?.label[language] || 'Job Seeker';
    return {
      hasJobPrep: false,
      isGeneralGuidance: true,
      hasRawDescription: false,
      jobTitle: roleLabel,
      industryId: 'it',
      industryLabel: INDUSTRY_LABELS.it[language],
      isTechRole: true,
      responsibilities: [],
      technicalSkills: [],
      softSkills: [],
      tools: [],
      employerExpectations: [],
      rawDescriptionSnippet: '',
    };
  }

  const jobTitle = valid.jobTitle.trim();
  const responsibilities = cleanExtractedList(valid.analysis.jobResponsibilities, 6);
  const technicalSkills = cleanExtractedList(valid.analysis.requiredTechnicalSkills, 8);
  const softSkills = cleanExtractedList(valid.analysis.requiredSoftSkills, 6);
  const tools = cleanExtractedList(valid.analysis.toolsAndTechnologies, 8);
  const employerExpectations = cleanExtractedList(valid.analysis.employerExpectations, 6);
  const rawDescription = (valid.rawDescription || '').trim();
  const isGeneral = isGeneralGuidanceProfile(valid);

  const industryId = inferWorkplaceIndustry(
    jobTitle,
    [...technicalSkills, ...tools, ...responsibilities],
    rawDescription,
  );
  const isTechRole =
    industryId === 'it' || isResumeTechRole(industryId, jobTitle);

  return {
    hasJobPrep: true,
    isGeneralGuidance: isGeneral,
    hasRawDescription: !isGeneral && rawDescription.length >= 20,
    jobTitle,
    companyName: valid.companyName?.trim() || undefined,
    industryId,
    industryLabel: INDUSTRY_LABELS[industryId]?.[language] || INDUSTRY_LABELS.other[language],
    isTechRole,
    responsibilities,
    technicalSkills,
    softSkills,
    tools,
    employerExpectations,
    rawDescriptionSnippet: rawDescription.slice(0, 1800),
  };
}

export function getCommDetailsPlaceholder(
  ctx: ResolvedWorkplaceJobContext,
  language: Language,
): string {
  if (ctx.industryId === 'food_beverage') {
    return tr(
      language,
      '例如：领班 Maya，客人点了热燕麦拿铁但做成冰美式，需要重做',
      'e.g., Shift Lead Maya, customer got iced coffee instead of hot oat latte',
      'cth., Ketua Syif Maya, pelanggan menerima kopi ais dan bukannya oat latte panas',
    );
  }
  if (ctx.industryId === 'administration') {
    return tr(
      language,
      '例如：主管 Sarah，月度报销表缺少两张收据日期，需今天下午 4 点前补齐',
      'e.g., Supervisor Sarah, expense form missing receipt dates, filing due 4 PM',
      'cth., Penyelia Sarah, borang tuntutan kurang tarikh resit, perlu dihantar jam 4 petang',
    );
  }
  if (ctx.industryId === 'retail') {
    return tr(
      language,
      '例如：店长 Ken，M 码外套货架已空，帮客人查仓库或通知补货',
      'e.g., Store Manager Ken, Medium jacket out on shelf, checking stockroom',
      'cth., Pengurus Kedai Ken, jaket saiz M habis di rak, semak stok stor',
    );
  }
  if (ctx.industryId === 'it') {
    return tr(
      language,
      '例如：主管 Alex，登录接口测试发现报错 500，希望延期到明天下午 3 点',
      'e.g., Lead Alex, login API returning 500 error, need until tomorrow 3 PM',
      'cth., Ketua Alex, API log masuk keluar ralat 500, perlukan masa sehingga 3 petang esok',
    );
  }
  const sampleDuty = ctx.responsibilities[0] || ctx.jobTitle;
  return tr(
    language,
    `例如：主管或同事姓名、关于「${sampleDuty}」的具体事项与时间`,
    `e.g., Supervisor Sarah, details about ${sampleDuty}, needed by 3 PM`,
    `cth., Penyelia Sarah, butiran tentang ${sampleDuty}, diperlukan sebelum jam 3 petang`,
  );
}

// ---------- BASELINE COMMUNICATION SCENARIOS BY INDUSTRY / ROLE ----------

function getFoodBeverageCommScenarios(language: Language): LocalizedCommScenarioItem[] {
  return [
    {
      id: 'fb_confirm_order',
      label: tr(
        language,
        '向顾客确认饮品订单与忌口细节',
        'Confirm a customer order and drink preferences',
        'Sahkan pesanan minuman dan pilihan pelanggan',
      ),
      description: tr(
        language,
        '点单或出杯前核对冷热、甜度、奶类，避免做错',
        'Double-check hot/iced, milk choice, or sweetness clearly before making the drink',
        'Semak suhu, jenis susu, atau tahap manis dengan jelas sebelum membancuh',
      ),
      templates: {
        simple: {
          short: {
            subject: tr(language, '确认饮品细节', 'Confirming order details', 'Pengesahan pesanan'),
            message: tr(
              language,
              '您好！我想先跟您确认一下：您点的是 [热/冰] 的 [饮品名称]，换成 [燕麦奶/少糖] 对吗？好的，我马上帮您制作！',
              'Hi! Just to make sure I get your drink right: you would like a [Hot/Iced] [Drink Name] with [Oat Milk / Less Sugar], correct? Thank you, I will make that now.',
              'Hai! Sekadar mengesahkan pesanan anda: satu [Minuman] [Panas/Sejuk] dengan [Susu Oat / Kurang Gula], betul? Baik, saya sediakan sekarang.',
            ),
            whyItWorks: tr(
              language,
              '简短复述关键选项（冷热与配料），让客人只需点头或回答“对”。',
              'Repeats the key choices clearly so the customer can confirm in one word.',
              'Mengulang pilihan utama dengan ringkas supaya pelanggan mudah mengesahkan.',
            ),
          },
          email: {
            subject: tr(
              language,
              '大宗/预订饮品订单确认：[客户/团体名称]',
              'Order Confirmation: [Customer / Group Name]',
              'Pengesahan Pesanan: [Nama Pelanggan]',
            ),
            message: tr(
              language,
              '[客户名字] 您好：\n\n感谢您的预订。以下为我们为您核对好的饮品明细：\n1. [饮品名称与数量]\n2. 备注要求：[冰热/无糖/奶类]\n\n如有需要调整的地方，请回复告诉我们。\n谢谢！\n[你的名字]',
              'Hi [Customer Name],\n\nThank you for your pre-order. Here is a quick check of your drinks:\n1. [Drink Name & Size] x [Qty]\n2. Notes: [Hot/Iced, Milk Choice]\n\nPlease let us know if anything needs to be changed.\n\nThank you,\n[Your Name]',
              'Hai [Nama Pelanggan],\n\nTerima kasih atas tempahan anda. Berikut ialah semakan ringkas pesanan:\n1. [Nama Minuman & Saiz] x [Kuantiti]\n2. Nota: [Panas/Sejuk, Jenis Susu]\n\nSila maklumkan jika ada sebarang perubahan.\n\nTerima kasih,\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '分点列出数量和特殊要求，减少出错风险。',
              'Uses numbered lines so quantity and dietary notes are easy to verify.',
              'Senarai bernombor memudahkan semakan kuantiti dan nota khas.',
            ),
          },
        },
        professional: {
          short: {
            subject: tr(language, '核对订单', 'Order verification', 'Semakan pesanan'),
            message: tr(
              language,
              '您好，为确保您的饮品口味完全符合要求，我再和您核对一次：大杯 [饮品名称]、[少冰/半糖]、使用 [奶类]。请问没问题吗？谢谢！',
              'Hello, I would like to confirm your order to ensure it is made just as you prefer: a large [Drink Name], [Hot/Iced], with [Milk Choice]. Does everything sound right?',
              'Salam sejahtera, bagi memastikan minuman anda menepati cita rasa, izinkan saya sahkan sekali lagi: [Nama Minuman] saiz besar, [Panas/Sejuk], dengan [Pilihan Susu]. Adakah semuanya tepat?',
            ),
            whyItWorks: tr(
              language,
              '礼貌且精准，展现对顾客体验和食品安全的重视。',
              'Polite, clear, and shows care for order accuracy and allergies.',
              'Sopan, tepat, dan menunjukkan keprihatinan terhadap ketepatan pesanan.',
            ),
          },
          email: {
            subject: tr(language, '订单细节最终确认：[订单编号]', 'Final Order Confirmation: #[Order ID]', 'Pengesahan Akhir Pesanan: #[No. Pesanan]'),
            message: tr(
              language,
              '尊敬的 [客户名字]：\n\n感谢您选择我们门店。现向您确认订单 #[订单编号] 的制作细节：\n- 饮品清单：[明细]\n- 过敏原/奶类备注：[备注]\n- 取餐时间：[时间]\n\n如无变动，我们将按此标准准时为您备好。感谢支持！\n\n[你的名字]',
              'Dear [Customer Name],\n\nThank you for your order #[Order ID]. Please confirm the preparation details below:\n- Items: [Drink List]\n- Milk / Allergy Notes: [Notes]\n- Pickup Time: [Time]\n\nPlease reply if any updates are needed prior to pickup.\n\nBest regards,\n[Your Name]',
              'Tuan/Puan [Nama Pelanggan],\n\nTerima kasih atas pesanan #[No. Pesanan]. Sila sahkan butiran penyediaan di bawah:\n- Senarai minuman: [Senarai]\n- Nota Susu / Alahan: [Nota]\n- Masa Ambil: [Masa]\n\nSila balas jika terdapat sebarang pindaan.\n\nYang benar,\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '适合团体外带或企业订单书面留痕。',
              'Clear written record for group pickups and dietary notes.',
              'Rekod bertulis yang kemas untuk tempahan berkumpulan.',
            ),
          },
        },
      },
    },
    {
      id: 'fb_handle_complaint',
      label: tr(
        language,
        '礼貌处理顾客对饮品或服务的投诉',
        'Handle a customer complaint calmly',
        'Tangani aduan pelanggan dengan tenang',
      ),
      description: tr(
        language,
        '当客人反映做错单、太冷或等待太久时，快速安抚并给出解决步骤',
        'Apologize calmly and offer an immediate fix when an order is wrong or delayed',
        'Mohon maaf dengan tenang dan tawarkan penyelesaian segera apabila pesanan tersilap',
      ),
      templates: {
        simple: {
          short: {
            subject: tr(language, '抱歉与重做说明', 'Order fix', 'Pembetulan pesanan'),
            message: tr(
              language,
              '非常抱歉让您久等/拿错了！您先别着急，我现在立刻为您重新做一杯对的 [饮品名称]，大概 [2-3 分钟] 就好，可以吗？',
              'I am very sorry about that mix-up! Thank you for telling me. I will remake your [Drink Name] right away—it will be ready in about [2-3 minutes].',
              'Maaf atas kesilapan ini! Terima kasih kerana memaklumkan. Saya akan bancuh semula [Nama Minuman] anda sekarang juga—siap dalam [2-3 minit].',
            ),
            whyItWorks: tr(
              language,
              '不争辩、先道歉，并立刻告诉客人明确的解决方式和等待时间。',
              'Avoids defensiveness and gives a clear, immediate action and timeframe.',
              'Tidak berhujah, terus memohon maaf dan memberi tindakan serta tempoh masa jelas.',
            ),
          },
          email: {
            subject: tr(language, '关于您今日门店订单的诚挚致歉', 'Apology Regarding Your Recent Visit', 'Permohonan Maaf Berkenaan Kunjungan Anda'),
            message: tr(
              language,
              '[顾客名字] 您好：\n\n很抱歉今天您的 [饮品/餐点] 没有达到标准。感谢您及时反馈。\n我们已经记录这次情况并告知当班主管，希望能为您免费补做一份或安排妥善处理。\n\n再次致歉，期待再为您服务。\n[你的名字]',
              'Hi [Customer Name],\n\nI am sorry that your [Drink/Order] today was not right. Thank you for letting us know.\nI have shared this with our shift lead, and we would be happy to remake your drink or make this right on your next visit.\n\nThank you,\n[Your Name]',
              'Hai [Nama Pelanggan],\n\nMaaf kerana [Minuman/Pesanan] anda hari ini tidak menepati pesanan. Terima kasih kerana memberitahu kami.\nSaya telah maklumkan perkara ini kepada ketua syif dan kami berbesar hati menggantikannya semula untuk anda.\n\nTerima kasih,\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '诚恳简洁，重点放在解决问题而不是找借口。',
              'Sincere and focused on fixing the mistake calmly.',
              'Ikhlas dan memberi tumpuan kepada penyelesaian masalah.',
            ),
          },
        },
        professional: {
          short: {
            subject: tr(language, '妥善处理客诉', 'Service recovery', 'Penyelesaian aduan'),
            message: tr(
              language,
              '十分抱歉给您带来不便，谢谢您提醒我们。我将马上为您重新制作正确的 [饮品名称]；如果您更希望由值班主管协助处理退款或补偿，我现在就帮您请主管过来。',
              'I sincerely apologize for the error with your order, and thank you for bringing it to our attention. I am remaking your [Drink Name] immediately, or I can invite my shift supervisor over if you prefer a refund.',
              'Saya memohon maaf atas kesilapan pada pesanan anda dan terima kasih kerana memaklumkan kami. Saya akan menyediakan semula [Nama Minuman] dengan segera, atau panggil penyelia syif jika anda mahu bayaran balik.',
            ),
            whyItWorks: tr(
              language,
              '提供两个明确选项（立刻重做或请主管协助），让顾客感到被尊重。',
              'Offers two clear choices (remake now or supervisor support) calmly.',
              'Memberi dua pilihan jelas (buat semula segera atau bantuan penyelia) dengan tenang.',
            ),
          },
          email: {
            subject: tr(language, '跟进回复：您的门店反馈与补偿安排', 'Follow-Up on Your Order Feedback', 'Susulan Maklum Balas Pesanan Anda'),
            message: tr(
              language,
              '尊敬的 [顾客名字]：\n\n非常抱歉您在本次消费中遇到了饮品制作差错。我们非常重视您的体验，已与团队核查改进。\n\n为表歉意，诚邀您凭此回复于下次光临时免费换取一杯同等饮品。如有任何其他建议，欢迎随时联系我们。\n\n此致\n[你的名字]',
              'Dear [Customer Name],\n\nPlease accept our sincere apologies for the mistake with your recent order. We appreciate your feedback and have reviewed our order-check steps.\n\nWe would be glad to offer a complimentary replacement on your next visit. Please let us know if there is anything else we can assist with.\n\nBest regards,\n[Your Name]',
              'Tuan/Puan [Nama Pelanggan],\n\nKami memohon maaf atas kesilapan pada pesanan anda baru-baru ini. Maklum balas anda amat dihargai bagi menambah baik semakan pesanan kami.\n\nKami berbesar hati menawarkan minuman gantian percuma pada kunjungan anda yang seterusnya.\n\nYang benar,\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '标准客服致歉结构，保持冷静礼貌。',
              'Clear, polite service-recovery follow-up.',
              'Struktur susulan khidmat pelanggan yang sopan dan profesional.',
            ),
          },
        },
      },
    },
    {
      id: 'fb_ask_colleague',
      label: tr(
        language,
        '高峰期向同事求助（补货或替手）',
        'Ask a colleague for assistance during rush hour',
        'Minta bantuan rakan sekerja semasa waktu sibuk',
      ),
      description: tr(
        language,
        '需要牛奶、杯子、或者希望同事帮忙照看收银/出杯台时使用',
        'Ask a teammate clearly to grab supplies, cover the counter, or help with a drink queue',
        'Minta rakan mengambil stok, menjaga kaunter, atau membantu pesanan dengan jelas',
      ),
      templates: {
        simple: {
          short: {
            subject: tr(language, '请求同事搭把手', 'Quick help at counter', 'Bantuan di kaunter'),
            message: tr(
              language,
              'Hi [同事名字]，前面现在有 [3] 位客人在排队，我这边 [冰块/牛奶] 快用完了。你方便帮我拿一下 [物品] 或者先顶一下收银吗？谢谢！',
              'Hi [Colleague Name], there are [3] orders lined up and I am almost out of [Milk/Cups]. When you have a second, could you grab [Item] or watch the register? Thank you!',
              'Hai [Nama Rakan], ada [3] pesanan beratur dan [Susu/Cawan] hampir habis. Boleh tolong ambilkan [Barang] atau jaga kaunter sebentar? Terima kasih!',
            ),
            whyItWorks: tr(
              language,
              '说清当前状况和只需要对方做的那 1 件事，忙的时候也能听懂。',
              'States what is needed in one short, specific request so teammates can act fast.',
              'Menyatakan satu bantuan spesifik dengan ringkas supaya rakan cepat faham.',
            ),
          },
          email: {
            subject: tr(language, '班次交接补充：[需要准备的物品]', 'Shift Note: Need help restocking [Item]', 'Nota Syif: Perlu bantuan stok [Barang]'),
            message: tr(
              language,
              '[同事名字] 您好：\n\n今天早班客流较多，目前吧台区的 [咖啡豆/纸杯] 余量不多。如果你接班后有空，麻烦帮我一起从库房补一点出来，谢谢！\n[你的名字]',
              'Hi [Colleague Name],\n\nToday was busy at the bar and [Cups/Oat Milk] are running low. Could you help restock those from the back when your shift starts? Thank you!\n\n[Your Name]',
              'Hai [Nama Rakan],\n\nKaunter agak sibuk hari ini dan stok [Cawan/Susu Oat] semakin berkurang. Boleh bantu tambah stok apabila syif anda bermula? Terima kasih!\n\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '清晰交代缺什么、去哪里拿，交接零误解。',
              'Clear handoff note without blaming anyone.',
              'Nota serah tugas yang jelas dan mesra.',
            ),
          },
        },
        professional: {
          short: {
            subject: tr(language, '吧台协同支援', 'Bar support check-in', 'Sokongan pasukan di bar'),
            message: tr(
              language,
              'Hi [同事名字]，目前等待区订单较多，我在制作区。方便你先协助接一下收银点单，或帮我从冷库补两盒 [牛奶] 吗？非常感谢！',
              'Hi [Colleague Name], I have a queue of drinks on the bar right now. Could you cover the POS counter for 5 minutes or pass me two cartons of [Milk] from the fridge? Appreciate it!',
              'Hai [Nama Rakan], terdapat beberapa pesanan minuman di bar sekarang. Boleh bantu jaga kaunter pembayaran selama 5 minit atau ambilkan dua kotak [Susu] dari peti sejuk? Terima kasih!',
            ),
            whyItWorks: tr(
              language,
              '分工明确（你做饮品 vs 同事看收银或拿货），高效有序。',
              'Divides roles clearly so rush-hour teamwork stays calm.',
              'Membahagikan tugas dengan jelas supaya kerja berpasukan kekal teratur.',
            ),
          },
          email: {
            subject: tr(language, '交接备忘：吧台补货与设备状态', 'Shift Handoff: Bar Stock & Station Note', 'Serah Syif: Nota Stok Bar & Stesen'),
            message: tr(
              language,
              '[同事名字] 您好：\n\n同步一下当前交接情况：\n- 需优先补充：[纸杯/糖浆]\n- 已完成清洁：[咖啡机蒸汽棒与台面]\n\n如有不清楚的地方随时发消息给我，祝下一班顺利！\n\n[你的名字]',
              'Hi [Colleague Name],\n\nQuick shift handoff summary:\n- Needs restocking: [Cups / Syrups]\n- Already cleaned: [Espresso wands & counter]\n\nFeel free to message me if anything is unclear. Have a smooth shift!\n\n[Your Name]',
              'Hai [Nama Rakan],\n\nRingkasan serah syif:\n- Perlu ditambah stok: [Cawan / Sirap]\n- Sudah dibersihkan: [Mesin kopi & kaunter]\n\nMesej saya jika ada apa-apa persoalan. Selamat bertugas!\n\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '把已完成和待补充事项分开列，交接班一目了然。',
              'Separates what is done vs what needs restocking cleanly.',
              'Mengasingkan tugas yang siap dan stok yang perlu ditambah dengan kemas.',
            ),
          },
        },
      },
    },
    {
      id: 'fb_supervisor_update',
      label: tr(
        language,
        '向店长或领班汇报缺货或设备异常',
        'Report low stock or equipment issue to supervisor',
        'Laporkan stok habis atau masalah mesin kepada penyelia',
      ),
      description: tr(
        language,
        '发现原料用完、冰箱温度异常或咖啡机报错时，及时清晰同步',
        'Share factual updates quickly when ingredients run out or a cafe machine has an issue',
        'Maklumkan dengan tepat apabila bahan habis atau mesin kopi bermasalah',
      ),
      templates: {
        simple: {
          short: {
            subject: tr(language, '原料/设备情况汇报', 'Stock / machine heads-up', 'Makluman stok / mesin'),
            message: tr(
              language,
              'Hi [领班名字]，跟您汇报一下：[燕麦奶/咖啡豆] 只剩最后 [1 盒]，另外 [磨豆机] 刚才有点卡住。我先把台面清理好，请问现在怎么处理比较好？',
              'Hi [Supervisor Name], quick update: we only have [1 carton] of [Oat Milk] left, and the [Grinder] is making an unusual noise. Should I switch to the backup or mark it out of stock?',
              'Hai [Nama Penyelia], makluman ringkas: [Susu Oat] tinggal [1 kotak] sahaja, dan [Pengisar] berbunyi pelik. Perlukah saya guna yang simpanan atau tandakan habis stok?',
            ),
            whyItWorks: tr(
              language,
              '客观说出数量与现象，并主动问下一步做法。',
              'Reports exact quantity/symptom and asks one clear next-step question.',
              'Melaporkan kuantiti dan gejala sebenar serta menanyakan langkah seterusnya.',
            ),
          },
          email: {
            subject: tr(language, '门店原料与设备报备：[门店名称]', 'Store Supply & Equipment Note', 'Laporan Stok & Peralatan Kedai'),
            message: tr(
              language,
              '[店长名字] 您好：\n\n向您同步今天班次的两项情况：\n1. 库存提醒：[物品名称] 已用完/仅剩少量。\n2. 设备状态：[设备名称] 出现 [具体问题]。\n\n我已经先贴上暂停使用/售罄提示，等待您的进一步安排。\n谢谢！\n[你的名字]',
              'Hi [Manager Name],\n\nSharing two quick updates from today’s shift:\n1. Low stock: [Item Name] has [Qty] remaining.\n2. Equipment note: [Machine] showed [Issue].\n\nI have temporarily marked [Item] unavailable to customers until advised.\n\nThank you,\n[Your Name]',
              'Hai [Nama Pengurus],\n\nBerikut ialah dua makluman daripada syif hari ini:\n1. Stok rendah: [Nama Barang] tinggal sedikit.\n2. Status peralatan: [Mesin] mengalami [Isu].\n\nSaya telah menandakan item tersebut habis sementara menunggu arahan anda.\n\nTerima kasih,\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '分条汇报并说明已采取的临时安全措施。',
              'Structured update showing immediate safe action already taken.',
              'Laporan tersusun bersama tindakan keselamatan awal yang telah diambil.',
            ),
          },
        },
        professional: {
          short: {
            subject: tr(language, '库存与设备异常报备', 'Inventory & equipment alert', 'Makluman inventori & peralatan'),
            message: tr(
              language,
              'Hi [主管名字]，同步一下运营状况：目前 [物料] 库存低于安全线（仅余 [数量]），同时 [设备] 出现 [故障表现]。我已暂止相关饮品点单，请指示后续是否联系维修或调货。',
              'Hi [Manager Name], flagging an operational update: [Ingredient] is down to [Qty], and our [Machine] is showing [Symptom]. I paused orders for affected drinks—please advise on restocking or repair.',
              'Hai [Nama Pengurus], memaklumkan status operasi: stok [Bahan] tinggal [Kuantiti], dan [Mesin] menunjukkan [Gejala]. Pesanan berkaitan telah dihentikan buat sementara—mohon arahan untuk tambah stok atau pembaikan.',
            ),
            whyItWorks: tr(
              language,
              '保护食品安全与客户预期，清晰等待指令。',
              'Protects quality and customer expectations while awaiting clear approval.',
              'Menjaga kualiti perkhidmatan sementara menunggu arahan penyelia.',
            ),
          },
          email: {
            subject: tr(language, '班次运营报备：[物料缺货/设备异常]', 'Shift Operational Report: [Stock / Machine Issue]', 'Laporan Operasi Syif: [Stok / Masalah Peralatan]'),
            message: tr(
              language,
              '[店长名字] 您好：\n\n向您汇报今日门店运行中遇到的异常：\n- 涉及物料/设备：[名称]\n- 实际观察现象：[具体描述]\n- 已采取临时措施：[已暂停售卖 / 已切换备用设备]\n\n请指示是否需要补充采购或报修。\n\n此致\n[你的名字]',
              'Dear [Manager Name],\n\nI am writing to report an operational issue from today’s shift:\n- Item / Equipment: [Name]\n- Observed Issue: [Factual detail]\n- Temporary Action Taken: [Paused item / Switched to backup]\n\nPlease let me know how you would like me to proceed.\n\nBest regards,\n[Your Name]',
              'Salam sejahtera [Nama Pengurus],\n\nSaya ingin melaporkan isu operasi daripada syif hari ini:\n- Bahan / Peralatan: [Nama]\n- Pemerhatian: [Butiran fakta]\n- Tindakan Sementara: [Henti jualan sementara / Guna unit simpanan]\n\nMohon maklumkan langkah susulan yang perlu diambil.\n\nYang benar,\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '事实清楚、不带情绪，方便店长快速决策。',
              'Factual and calm so your manager can decide immediately.',
              'Berfakta dan tenang supaya pengurus mudah membuat keputusan.',
            ),
          },
        },
      },
    },
  ];
}

function getAdminCommScenarios(language: Language): LocalizedCommScenarioItem[] {
  return [
    {
      id: 'admin_respond_email',
      label: tr(
        language,
        '清晰礼貌地回复工作邮件',
        'Respond clearly to a work email',
        'Membalas e-mel kerja dengan jelas dan sopan',
      ),
      description: tr(
        language,
        '收到同事、客户或供应商邮件咨询时，分点给出准确答复',
        'Reply cleanly to questions, confirm receipt, and list exact next steps or dates',
        'Balas pertanyaan dengan teratur, sahkan penerimaan, dan nyatakan tarikh atau langkah jelas',
      ),
      templates: {
        simple: {
          short: {
            subject: tr(language, '收到邮件回复', 'Confirming email received', 'Pengesahan e-mel diterima'),
            message: tr(
              language,
              '您好 [对方名字]，已收到您的邮件。关于 [事项]，答案是 [简要说明]。相关文件会在 [今天下午 4 点] 前发给您，谢谢！',
              'Hi [Name], thank you for your email. Regarding [Topic], here is the update: [Short Answer]. I will send the file by [4 PM today]. Thank you!',
              'Hai [Nama], terima kasih atas e-mel anda. Berkenaan [Perkara], maklumannya ialah [Jawapan Ringkas]. Fail akan dihantar sebelum [4 petang hari ini].',
            ),
            whyItWorks: tr(
              language,
              '先确认已收到，再一句答复重点和交付时间。',
              'Confirms receipt immediately and gives a direct answer plus timeline.',
              'Mengesahkan penerimaan serta memberi jawapan terus dan masa penghantaran.',
            ),
          },
          email: {
            subject: tr(language, '回复：[原邮件主题]', 'Re: [Original Email Subject]', 'Bls: [Subjek E-mel Asal]'),
            message: tr(
              language,
              '[对方名字] 您好：\n\n感谢您的来信。已收到您关于 [事项] 的咨询，回复如下：\n1. [重点回答 1]\n2. [重点回答 2 / 附件说明]\n\n如有其他需要补充的信息，欢迎随时告诉我。\n谢谢！\n[你的名字]',
              'Hi [Name],\n\nThank you for your email regarding [Topic]. Here are the details:\n1. [Answer Point 1]\n2. [Answer Point 2 / Attached File]\n\nPlease let me know if you need anything else.\n\nThank you,\n[Your Name]',
              'Hai [Nama],\n\nTerima kasih atas e-mel anda mengenai [Perkara]. Berikut ialah maklum balas:\n1. [Butiran 1]\n2. [Butiran 2 / Fail Dilampirkan]\n\nSila maklumkan jika memerlukan maklumat tambahan.\n\nTerima kasih,\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '编号回答让邮件非常整洁，收件人不用在长段落里找重点。',
              'Numbered points keep email replies scannable and clear.',
              'Jawapan bernombor menjadikan e-mel mudah dibaca dengan cepat.',
            ),
          },
        },
        professional: {
          short: {
            subject: tr(language, '快速邮件答复', 'Prompt email response', 'Balasan e-mel pantas'),
            message: tr(
              language,
              '您好 [对方名字]，感谢来信同步。我已确认 [事项] 的记录，相关资料已整理妥当，将于 [日期/时间] 前正式邮件发送给您。',
              'Hello [Name], thank you for reaching out. I have reviewed our records for [Topic] and will share the finalized document with you by [Time/Date].',
              'Salam sejahtera [Nama], terima kasih kerana menghubungi. Saya telah menyemak rekod bagi [Perkara] dan akan menghantar dokumen lengkap sebelum [Masa/Tarikh].',
            ),
            whyItWorks: tr(
              language,
              '简短专业，给对方明确的完成预期。',
              'Courteous and establishes a clear timeframe.',
              'Sopan dan memberi jangkaan masa yang jelas.',
            ),
          },
          email: {
            subject: tr(language, '回复：[原邮件主题] — 资料确认与说明', 'Re: [Original Subject] — Confirmation & Details', 'Bls: [Subjek Asal] — Pengesahan & Butiran'),
            message: tr(
              language,
              '尊敬的 [对方名字]：\n\n感谢您的邮件。关于您询问的 [事项]，我已核对最新记录并汇总如下：\n- 当前状态：[状态说明]\n- 附件/参考文件：[文件名]\n- 后续时间安排：[日期]\n\n如仍有任何疑问，请随时联系我。\n\n此致\n[你的名字]',
              'Dear [Name],\n\nThank you for your message. I have verified the latest records regarding [Topic]:\n- Status: [Current Status]\n- Attachment: [File Name]\n- Next Step / Date: [Date]\n\nPlease let me know if any additional details are required.\n\nBest regards,\n[Your Name]',
              'Tuan/Puan [Nama],\n\nTerima kasih atas e-mel anda. Saya telah menyemak rekod terkini berhubung [Perkara]:\n- Status: [Status Semasa]\n- Lampiran: [Nama Fail]\n- Langkah Seterusnya / Tarikh: [Tarikh]\n\nSila maklumkan sekiranya memerlukan maklumat lanjut.\n\nYang benar,\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '结构标准的行政商务邮件，信息完整不遗漏。',
              'Structured administrative format covering status, file, and date.',
              'Format pentadbiran profesional merangkumi status, fail, dan tarikh.',
            ),
          },
        },
      },
    },
    {
      id: 'admin_supervisor_comm',
      label: tr(
        language,
        '向主管确认多项任务的优先顺序',
        'Communicate with supervisors about task priorities',
        'Berkomunikasi dengan penyelia tentang keutamaan tugasan',
      ),
      description: tr(
        language,
        '当同时收到多个表格、日程或行政任务时，确认先做哪一项',
        'Confirm which task comes first and clarify deadlines when multiple admin duties arrive',
        'Sahkan tugasan mana yang perlu didahulukan apabila menerima beberapa tugas serentak',
      ),
      templates: {
        simple: {
          short: {
            subject: tr(language, '确认任务顺序', 'Checking priority order', 'Semak urutan tugas'),
            message: tr(
              language,
              'Hi [主管名字]，我目前手上有 [任务A] 和 [任务B]。为了先交您最急的一份，请问我先做哪一个比较好？',
              'Hi [Supervisor Name], I currently have [Task A] and [Task B] on my list. Which one would you like me to finish first?',
              'Hai [Nama Penyelia], saya ada [Tugasan A] dan [Tugasan B] sekarang. Yang manakah anda mahu saya siapkan dahulu?',
            ),
            whyItWorks: tr(
              language,
              '一句话把两件事摆出来，主管只需要选 A 或 B。',
              'Lists both tasks clearly so your supervisor can answer in two words.',
              'Menyenaraikan kedua-dua tugas supaya penyelia mudah memilih A atau B.',
            ),
          },
          email: {
            subject: tr(language, '请示优先顺序：[任务A] 与 [任务B]', 'Priority Check: [Task A] & [Task B]', 'Semakan Keutamaan: [Tugasan A] & [Tugasan B]'),
            message: tr(
              language,
              '[主管名字] 您好：\n\n向您汇报我今天的待办安排，目前同时收到以下两项急件：\n1. [任务A]（预计需时 [X] 分钟）\n2. [任务B]（预计需时 [Y] 分钟）\n\n请问哪一项最优先需要您今天签字或发出去？我会立刻先处理那一项。\n谢谢！\n[你的名字]',
              'Hi [Supervisor Name],\n\nI have two urgent tasks to handle today:\n1. [Task A] (takes about [X] mins)\n2. [Task B] (takes about [Y] mins)\n\nWhich one should I complete first so you have it on time?\n\nThank you,\n[Your Name]',
              'Hai [Nama Penyelia],\n\nSaya mempunyai dua tugasan segera hari ini:\n1. [Tugasan A] (anggaran [X] minit)\n2. [Tugasan B] (anggaran [Y] minit)\n\nYang manakah perlu saya utamakan dahulu supaya sempat disiapkan?\n\nTerima kasih,\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '附上大概所需时间，主管很容易帮你排好顺序。',
              'Including time estimates helps your supervisor prioritize accurately.',
              'Menyertakan anggaran masa memudahkan penyelia menyusun keutamaan.',
            ),
          },
        },
        professional: {
          short: {
            subject: tr(language, '任务优先级确认', 'Priority alignment', 'Penyelarasan keutamaan'),
            message: tr(
              language,
              'Hi [主管名字]，同步一下当前工作队列：我正推进 [任务A]，同时收到 [任务B]。为保障关键截止时间，请确认我应优先完成 [任务A] 还是先切换至 [任务B]？',
              'Hi [Supervisor Name], quick priority check: I am working on [Task A] and just received [Task B]. Which item is higher priority for today’s deadline?',
              'Hai [Nama Penyelia], semakan keutamaan ringkas: saya sedang menyiapkan [Tugasan A] dan baru menerima [Tugasan B]. Tugasan mana yang lebih utama untuk tarikh akhir hari ini?',
            ),
            whyItWorks: tr(
              language,
              '冷静专业，体现可靠的时间管理习惯。',
              'Calm, organized, and shows proactive deadline awareness.',
              'Tenang, teratur, dan menunjukkan pengurusan masa yang baik.',
            ),
          },
          email: {
            subject: tr(language, '工作优先级与时间安排确认', 'Confirmation of Task Priorities for Today', 'Pengesahan Keutamaan Tugasan Hari Ini'),
            message: tr(
              language,
              '[主管名字] 您好：\n\n为确保今日各项行政支持工作按轻重缓急准时交付，向您确认以下两项任务的处理顺序：\n- 任务 1：[任务A]（原定截止：[时间]）\n- 任务 2：[任务B]（刚收到安排）\n\n若您确认优先 [任务A/B]，我将先专注完成该项后再衔接下一项。感谢您的指示！\n\n此致\n[你的名字]',
              'Dear [Supervisor Name],\n\nTo ensure the most urgent items are delivered on time today, could you confirm the preferred order between:\n- [Task A] (due [Time])\n- [Task B] (newly assigned)\n\nI will focus on your top choice first and keep you updated once complete.\n\nBest regards,\n[Your Name]',
              'Salam sejahtera [Nama Penyelia],\n\nBagi memastikan tugasan paling mendesak disiapkan tepat pada masanya hari ini, boleh sahkan urutan pilihan antara:\n- [Tugasan A] (masa akhir [Masa])\n- [Tugasan B] (tugasan baharu)\n\nSaya akan fokus pada keutamaan pertama dahulu.\n\nYang benar,\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '明确展示当前工作量和截止时间，方便主管协调。',
              'Makes deadlines visible and keeps work predictable.',
              'Menjadikan jadual kerja lebih jelas dan terkawal.',
            ),
          },
        },
      },
    },
    {
      id: 'admin_document_request',
      label: tr(
        language,
        '处理同事或部门的文件资料调取请求',
        'Handle document or record requests',
        'Urus permintaan dokumen atau fail',
      ),
      description: tr(
        language,
        '需要发送文件、归档证明，或核对对方是否有权限领取时使用',
        'Share requested files cleanly or politely check approval for confidential records',
        'Hantar fail yang diminta dengan kemas atau semak kebenaran bagi dokumen sulit',
      ),
      templates: {
        simple: {
          short: {
            subject: tr(language, '发送所需文件', 'Document shared', 'Dokumen dikongsikan'),
            message: tr(
              language,
              'Hi [同事名字]，您要的 [文件名称] 我已经找到并放到 [共享文件夹/发到您邮箱] 了，请查收！如果有不对的版本请告诉我。',
              'Hi [Name], I found the [Document Name] you asked for and sent it to [Folder / Email]. Please let me know if you need another version!',
              'Hai [Nama], saya sudah jumpa [Nama Dokumen] yang anda minta dan hantar ke [Folder / E-mel]. Beritahu saya jika perlukan versi lain!',
            ),
            whyItWorks: tr(
              language,
              '清楚告知文件已发到哪里，方便对方立刻打开。',
              'States clearly where the file was sent and invites quick confirmation.',
              'Menyatakan lokasi dokumen dengan jelas untuk rujukan pantas.',
            ),
          },
          email: {
            subject: tr(language, '文件发送：[文件名称]', 'Requested Document: [Document Name]', 'Dokumen Diminta: [Nama Dokumen]'),
            message: tr(
              language,
              '[对方名字] 您好：\n\n附件为您申请调取的 [文件名称]（更新日期：[日期]）。\n如果这是一个需要保密或主管批准的文件，请确认 [主管名字] 已知悉，感谢配合！\n\n谢谢，\n[你的名字]',
              'Hi [Name],\n\nPlease find attached the requested [Document Name] (dated [Date]).\nIf this record requires manager sign-off, please let me know once [Supervisor] confirms approval so I can log it.\n\nThank you,\n[Your Name]',
              'Hai [Nama],\n\nBersama ini dilampirkan [Nama Dokumen] bertarikh [Tarikh] seperti yang diminta.\nJika dokumen ini memerlukan kelulusan penyelia, sila maklumkan setelah disahkan untuk rekod kami.\n\nTerima kasih,\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '附带文件日期与合规提醒，稳妥专业。',
              'Includes file date and polite compliance check.',
              'Menyertakan tarikh fail dan semakan pematuhan dengan sopan.',
            ),
          },
        },
        professional: {
          short: {
            subject: tr(language, '文件请求确认', 'Document request update', 'Kemas kini permintaan dokumen'),
            message: tr(
              language,
              'Hi [同事名字]，已收到您对 [文件名称] 的调阅请求。因该文件属于部门内部资料，我先按规定向 [主管名字] 确认抄送授权，获批后立即发送给您，谢谢理解。',
              'Hi [Name], I received your request for [Document Name]. Since it contains internal records, I am confirming approval with [Supervisor] first and will send it right after.',
              'Hai [Nama], saya terima permintaan anda untuk [Nama Dokumen]. Memandangkan ia dokumen dalaman, saya sedang mengesahkan kebenaran dengan [Penyelia] dahulu dan akan menghantarnya sebaik diluluskan.',
            ),
            whyItWorks: tr(
              language,
              '把隐私/权限核查归因于标准公司流程，避免对方觉得被针对。',
              'Frames permission checks as standard office policy.',
              'Merujuk semakan kebenaran sebagai polisi standard pejabat.',
            ),
          },
          email: {
            subject: tr(language, '资料调取回复：[文件名称]', 'Document Request: [Document Name]', 'Permintaan Dokumen: [Nama Dokumen]'),
            message: tr(
              language,
              '[对方名字] 您好：\n\n关于您申请的 [文件名称]，说明如下：\n- 文件名称及版本：[名称与日期]\n- 获取方式：[见附件 / 已获主管批准]\n\n如需要归档编号或额外附表，请随时告知。\n\n此致\n[你的名字]',
              'Dear [Name],\n\nRegarding your request for [Document Name]:\n- Document & Version: [Name / Date]\n- Delivery: [Attached / Shared folder link]\n\nPlease let me know if you also require the reference filing number.\n\nBest regards,\n[Your Name]',
              'Tuan/Puan [Nama],\n\nBerkenaan permintaan anda bagi [Nama Dokumen]:\n- Dokumen & Versi: [Nama / Tarikh]\n- Penghantaran: [Dilampirkan / Pautan folder]\n\nSila maklumkan sekiranya anda memerlukan nombor rujukan fail.\n\nYang benar,\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '版本清晰，方便档案追踪。',
              'Clear version tracking for office records.',
              'Penjejakan versi fail yang kemas untuk rekod pentadbiran.',
            ),
          },
        },
      },
    },
    {
      id: 'admin_missing_info',
      label: tr(
        language,
        '礼貌向同事或申请人索取表格缺失信息',
        'Ask for missing information on a form or file',
        'Minta maklumat yang tertinggal pada borang atau rekod',
      ),
      description: tr(
        language,
        '收到缺日期、缺签名、缺发票编号的表格时，精确指出缺哪一栏',
        'Politely list the exact missing boxes or details needed before filing',
        'Nyatakan ruang atau maklumat tepat yang masih kosong sebelum pengarkiban',
      ),
      templates: {
        simple: {
          short: {
            subject: tr(language, '补充表格缺少的信息', 'Missing info on form', 'Maklumat borang belum lengkap'),
            message: tr(
              language,
              'Hi [名字]，我刚才核对您的 [表格名称] 时，发现还差这两项：[1. 日期] 和 [2. 签名]。您方便补发给我吗？补好后我就能帮您提交啦！',
              'Hi [Name], while checking your [Form Name], I noticed two missing items: [1. Receipt Date] and [2. Signature]. Could you send those so I can process it for you?',
              'Hai [Nama], semasa menyemak [Nama Borang] anda, dua perkara masih kosong: [1. Tarikh Resit] dan [2. Tandatangan]. Boleh kongsikan supaya saya dapat proses segera?',
            ),
            whyItWorks: tr(
              language,
              '明确列出缺哪 1、2 项，并说明补齐后就能帮对方办妥，语气友好不指责。',
              'Names the exact missing items and connects them to helping finish their request.',
              'Menyenaraikan item tepat yang tertinggal dengan nada membantu.',
            ),
          },
          email: {
            subject: tr(language, '请补充信息以完成 [表格/申请名称]', 'Quick Info Needed to Process [Form/Request]', 'Maklumat Diperlukan untuk Memproses [Borang/Permohonan]'),
            message: tr(
              language,
              '[对方名字] 您好：\n\n我已收到您提交的 [表格/资料名称]。在正式归档/提交前，还需要请您补充以下信息：\n1. [缺失栏位 1]\n2. [缺失栏位 2]\n\n请您在 [日期/时间] 前回复给我即可。感谢您的配合！\n[你的名字]',
              'Hi [Name],\n\nThank you for sending [Form Name]. Before I can file and complete this request, could you kindly provide:\n1. [Missing Field 1]\n2. [Missing Field 2]\n\nIf you can reply by [Time/Date], I will finalize it right away.\n\nThank you,\n[Your Name]',
              'Hai [Nama],\n\nTerima kasih kerana menghantar [Nama Borang]. Sebelum saya dapat memprosesnya, mohon lengkapkan:\n1. [Ruangan Kosong 1]\n2. [Ruangan Kosong 2]\n\nJika dapat dibalas sebelum [Masa/Tarikh], saya akan selesaikan segera.\n\nTerima kasih,\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '给出清晰编号清单和截止时间，减少往返邮件。',
              'Clear bullet list and gentle deadline prevent back-and-forth emails.',
              'Senarai bernombor dan tarikh akhir jelas mengurangkan e-mel berulang.',
            ),
          },
        },
        professional: {
          short: {
            subject: tr(language, '资料补全提醒', 'Incomplete form notice', 'Peringatan maklumat tidak lengkap'),
            message: tr(
              language,
              '您好 [对方名字]，我在审核 [表格名称] 时发现 [栏位名称] 尚未填写。请于 [时间] 前补充后发回，以便按时完成本月归档，谢谢！',
              'Hello [Name], during a routine check on [Form Name], I noticed [Field Name] is blank. Could you share that detail by [Time] so we meet today’s filing cutoff?',
              'Salam sejahtera [Nama], semasa semakan rutin [Nama Borang], bahagian [Nama Ruangan] masih kosong. Mohon kemukakan sebelum [Masa] supaya sempat dimasukkan dalam rekod hari ini.',
            ),
            whyItWorks: tr(
              language,
              '说明这是“例行核对”且为了赶上归档截止期，客观且易于配合。',
              'Calls it a routine check tied to a concrete filing cutoff.',
              'Menjelaskan ia semakan rutin untuk memenuhi masa tutup rekod.',
            ),
          },
          email: {
            subject: tr(language, '资料补充请求：[表格/记录名称]', 'Action Needed: Missing Details for [Form Name]', 'Tindakan Diperlukan: Maklumat Tertinggal pada [Nama Borang]'),
            message: tr(
              language,
              '尊敬的 [对方名字]：\n\n感谢提交 [表格名称]。为确保档案完整合规，烦请补充以下缺失项：\n- 缺失内容 1：[具体说明]\n- 缺失内容 2：[具体说明]\n\n请于 [日期/时间] 前回复本邮件或上传更新版本，收到后我将第一时间跟进处理。\n\n此致\n[你的名字]',
              'Dear [Name],\n\nThank you for submitting [Form Name]. To complete our records accurately, please provide the following missing items:\n- [Missing Detail 1]\n- [Missing Detail 2]\n\nKindly reply or send an updated copy by [Time/Date] so we can proceed without delay.\n\nBest regards,\n[Your Name]',
              'Tuan/Puan [Nama],\n\nTerima kasih atas penghantaran [Nama Borang]. Bagi melengkapkan rekod kami dengan tepat, mohon kemukakan maklumat berikut:\n- [Maklumat 1]\n- [Maklumat 2]\n\nSila balas atau hantar salinan terkini sebelum [Masa/Tarikh].\n\nYang benar,\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '标准的行政核对沟通格式，礼貌又准确。',
              'Polite and exact administrative follow-up.',
              'Format susulan pentadbiran yang sopan dan tepat.',
            ),
          },
        },
      },
    },
  ];
}

function getRetailCommScenarios(language: Language): LocalizedCommScenarioItem[] {
  return [
    {
      id: 'retail_help_customer',
      label: tr(
        language,
        '主动礼貌地接待与帮助顾客',
        'Greet and help customers find items',
        'Sapa dan bantu pelanggan mencari barangan',
      ),
      description: tr(
        language,
        '顾客进店看货架或寻找尺码、货品位置时使用的简短友好话术',
        'Short, calm phrases to welcome shoppers and check sizes, prices, or aisles',
        'Ayat ringkas dan mesra untuk membantu pelanggan mencari saiz, harga, atau rak barang',
      ),
      templates: {
        simple: {
          short: {
            subject: tr(language, '帮助顾客找商品', 'Helping a shopper', 'Membantu pelanggan'),
            message: tr(
              language,
              '您好，欢迎光临！请问您今天想找哪一类商品或尺码？如果您想自己先逛，也可以随时叫我帮您看！',
              'Hello, welcome in! Is there a specific item or size I can help you find today? Or feel free to browse and let me know if you need anything.',
              'Hai, selamat datang! Adakah barang atau saiz tertentu yang saya boleh bantu carikan hari ini? Jika ingin melihat dahulu, beritahu sahaja jika perlukan bantuan.',
            ),
            whyItWorks: tr(
              language,
              '给出“需要帮忙”或“先自己看”两个无压力选择。',
              'Gives customers a low-pressure option to ask for help or browse freely.',
              'Memberi pilihan tanpa tekanan kepada pelanggan.',
            ),
          },
          email: {
            subject: tr(language, '门店咨询回复：[商品名称] 现货查询', 'Store Inquiry: Availability of [Product Name]', 'Pertanyaan Kedai: Stok [Nama Produk]'),
            message: tr(
              language,
              '[顾客名字] 您好：\n\n感谢您询问 [商品名称]。我已帮您确认目前门店有 [颜色/尺码] 现货，价格为 [RM XX]。\n如果您需要我们为您保留到今天 [时间]，请回复告诉我。\n\n谢谢！\n[你的名字]',
              'Hi [Customer Name],\n\nThank you for asking about [Product Name]. We currently have [Color/Size] in stock for [Price].\nPlease reply if you would like us to hold one at the counter until [Time] today.\n\nThank you,\n[Your Name]',
              'Hai [Nama Pelanggan],\n\nTerima kasih kerana bertanya tentang [Nama Produk]. Kami mempunyai stok [Warna/Saiz] pada harga [RM XX].\nSila balas jika anda mahu kami simpankan di kaunter sehingga [Masa] hari ini.\n\nTerima kasih,\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '直接给出现货、价格和可预留时间。',
              'Gives clear stock status, price, and hold option right away.',
              'Memberi status stok, harga, dan pilihan tempahan dengan jelas.',
            ),
          },
        },
        professional: {
          short: {
            subject: tr(language, '专业迎宾协助', 'Customer assistance', 'Bantuan pelanggan'),
            message: tr(
              language,
              '您好！请问您今天在找 [商品类别] 吗？[商品A] 目前放在 [区域] 货架，如果您需要其他尺码或帮您查库存，我可以马上为您查询。',
              'Hello! Welcome to the store. Our [Item Category] section is right on [Aisle/Area]. I would be happy to check other sizes or stockroom availability if needed.',
              'Salam sejahtera! Bahagian [Kategori Barang] terletak di [Lorong/Kawasan]. Saya sedia menyemak saiz lain atau stok stor untuk anda jika perlu.',
            ),
            whyItWorks: tr(
              language,
              '给出明确位置和可协助的具体事项（查尺码/查库存）。',
              'Gives exact aisle direction plus clear concrete help.',
              'Memberi arah tepat dan bantuan khusus.',
            ),
          },
          email: {
            subject: tr(language, '商品查询回复：[商品名称]', 'Product Availability Update: [Product Name]', 'Maklumat Stok Produk: [Nama Produk]'),
            message: tr(
              language,
              '尊敬的 [顾客名字]：\n\n感谢您的来信咨询。您关注的 [商品名称] 目前门店库存如下：\n- 可选规格：[尺码/颜色]\n- 门店售价：[RM XX]\n- 取货/预留说明：[说明]\n\n欢迎随时光临或回复告知您的需要。\n\n此致\n[你的名字]',
              'Dear [Customer Name],\n\nThank you for contacting us regarding [Product Name]. Here are our current store details:\n- Available options: [Sizes / Colors]\n- Price: [Price]\n- Pickup / Hold policy: [Details]\n\nPlease let us know if we can set an item aside for you.\n\nBest regards,\n[Your Name]',
              'Tuan/Puan [Nama Pelanggan],\n\nTerima kasih kerana menghubungi kami mengenai [Nama Produk]. Berikut ialah butiran stok semasa:\n- Pilihan tersedia: [Saiz / Warna]\n- Harga: [RM XX]\n- Tempahan: [Butiran]\n\nSila maklumkan jika anda mahu kami simpankan item untuk anda.\n\nYang benar,\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '分条展示规格、售价和预留方式，清楚礼貌。',
              'Clean bullet summary of stock, price, and pickup.',
              'Ringkasan kemas tentang stok, harga, dan cara pengambilan.',
            ),
          },
        },
      },
    },
    {
      id: 'retail_explain_product',
      label: tr(
        language,
        '简单清楚地向顾客介绍商品特点与价格',
        'Explain product features and pricing simply',
        'Terangkan ciri produk dan harga dengan ringkas',
      ),
      description: tr(
        language,
        '用 1-2 个具体优点、适用场景和优惠价对比帮顾客做决定',
        'Highlight 2 clear features, care tips, or promo differences without overwhelming details',
        'Kongsi 2 ciri utama, cara penjagaan, atau perbezaan harga promosi dengan mudah',
      ),
      templates: {
        simple: {
          short: {
            subject: tr(language, '商品介绍要点', 'Product explanation', 'Penerangan produk'),
            message: tr(
              language,
              '这一款 [商品名称] 有两个主要优点：第一，[材质/耐用功能]；第二，现在有 [活动折扣]，折后是 [价格]。如果您想要更轻便一点，旁边这一款也很适合。',
              'This [Product Name] has two helpful features: first, [Feature 1]; second, [Feature 2]. It is currently [Price]. If you want something lighter, this option next to it is also good.',
              '[Nama Produk] ini mempunyai dua kelebihan utama: pertama, [Ciri 1]; kedua, [Ciri 2]. Harganya kini [RM XX]. Jika mahu yang lebih ringan, pilihan di sebelahnya juga sesuai.',
            ),
            whyItWorks: tr(
              language,
              '每次只说 2 个重点和价格，避免信息过多让顾客听晕。',
              'Keeps explanation to 2 clear facts plus price so shoppers decide easily.',
              'Menerangkan 2 fakta utama dan harga supaya mudah difahami.',
            ),
          },
          email: {
            subject: tr(language, '为您整理的产品说明：[商品A] 与 [商品B]', 'Product Comparison: [Item A] vs [Item B]', 'Perbandingan Produk: [Item A] lwn [Item B]'),
            message: tr(
              language,
              '[顾客名字] 您好：\n\n您刚才询问的两款产品区别如下：\n- [商品A]（[价格]）：适合 [使用场景]，特点是 [优点]。\n- [商品B]（[价格]）：适合 [使用场景]，特点是 [优点]。\n\n希望能帮到您，欢迎随时提问！\n[你的名字]',
              'Hi [Customer Name],\n\nHere is a simple comparison of the two items:\n- [Item A] ([Price]): Best for [Use Case]; key benefit: [Feature].\n- [Item B] ([Price]): Best for [Use Case]; key benefit: [Feature].\n\nLet me know if you have any questions!\n\n[Your Name]',
              'Hai [Nama Pelanggan],\n\nBerikut ialah perbandingan ringkas dua produk tadi:\n- [Item A] ([Harga]): Sesuai untuk [Kegunaan]; kelebihan: [Ciri].\n- [Item B] ([Harga]): Sesuai untuk [Kegunaan]; kelebihan: [Ciri].\n\nBeritahu saya jika ada soalan lain!\n\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '左右对照，顾客很容易挑出合适的一款。',
              'Side-by-side comparison makes choosing easy.',
              'Perbandingan bersebelahan memudahkan pelanggan memilih.',
            ),
          },
        },
        professional: {
          short: {
            subject: tr(language, '产品说明与对比', 'Product guidance', 'Panduan produk'),
            message: tr(
              language,
              '这款 [商品名称] 主打 [核心特点]，质保/退换期为 [天数]。如果您的预算在 [范围] 左右，我推荐这一款，性价比最合适。需要我帮您拆封看看实物细节吗？',
              'This [Product Name] focuses on [Key Benefit] and includes a [Warranty/Return Period]. For your budget, this model offers the best balance. Would you like to compare it side by side with the standard model?',
              '[Nama Produk] ini menonjolkan [Kelebihan Utama] serta disertakan [Tempoh Jaminan/Pulangan]. Untuk bajet anda, model ini paling berbaloi. Mahu lihat perbandingan dengan model standard?',
            ),
            whyItWorks: tr(
              language,
              '结合顾客预算、优点和售后保障，可信度高。',
              'Connects product benefits to budget and return policy.',
              'Mengaitkan kelebihan produk dengan bajet serta polisi jaminan.',
            ),
          },
          email: {
            subject: tr(language, '产品详细规格说明：[商品名称]', 'Product Information & Pricing: [Product Name]', 'Maklumat & Harga Produk: [Nama Produk]'),
            message: tr(
              language,
              '尊敬的 [顾客名字]：\n\n感谢您咨询 [商品名称]。现将主要规格与当前优惠说明如下：\n- 适用场景：[用途]\n- 主要卖点：[亮点 1-2 条]\n- 当前售价与退换政策：[价格与 7 天无理由/小票凭证]\n\n期待再次为您服务。\n\n此致\n[你的名字]',
              'Dear [Customer Name],\n\nThank you for your interest in [Product Name]. Summary of key details:\n- Best use: [Purpose]\n- Main features: [1-2 benefits]\n- Price & return policy: [Price & Policy]\n\nPlease feel free to reply with any follow-up questions.\n\nBest regards,\n[Your Name]',
              'Tuan/Puan [Nama Pelanggan],\n\nTerima kasih kerana berminat dengan [Nama Produk]. Ringkasan butiran:\n- Kegunaan sesuai: [Tujuan]\n- Ciri utama: [1-2 kelebihan]\n- Harga & polisi pemulangan: [Harga & Polisi]\n\nSila hubungi kami jika ada pertanyaan lanjut.\n\nYang benar,\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '重点明确、覆盖价格与售后政策。',
              'Covers features, price, and policy cleanly.',
              'Merangkumi ciri, harga, dan polisi dengan teratur.',
            ),
          },
        },
      },
    },
    {
      id: 'retail_handle_complaint',
      label: tr(
        language,
        '冷静处理顾客对商品的不满或退换货请求',
        'Handle product complaints or return requests',
        'Tangani aduan produk atau permintaan tukar barang',
      ),
      description: tr(
        language,
        '遇到商品瑕疵、价格误解或顾客情绪不满时保持礼貌并按门店流程解决',
        'Stay calm, listen, explain store return rules clearly, or invite a supervisor',
        'Kekal tenang, dengar aduan, terangkan polisi kedai dengan jelas, atau panggil penyelia',
      ),
      templates: {
        simple: {
          short: {
            subject: tr(language, '协助处理退换货', 'Helping with a return', 'Membantu urusan pemulangan'),
            message: tr(
              language,
              '非常抱歉给您带来不好的体验，谢谢您拿过来反馈。按照门店流程，只要有小票且在 [7] 天内，我可以马上帮您换一个全新的，或者如果您想直接退款，我请值班经理过来为您办理可以吗？',
              'I am sorry this item did not work as expected. With your receipt, I can help exchange it for a new one right here, or I can call my manager over right now to assist with a refund.',
              'Maaf kerana barangan ini tidak menepati jangkaan anda. Dengan resit pembelian, saya boleh terus bantu tukar kepada yang baharu, atau panggil pengurus untuk bantu bayaran balik.',
            ),
            whyItWorks: tr(
              language,
              '先安抚道歉，再清晰说出门店规则和两个解决途径。',
              'Acknowledges frustration calmly and offers clear next steps within store policy.',
              'Mengakui isu dengan tenang dan menawarkan penyelesaian mengikut polisi kedai.',
            ),
          },
          email: {
            subject: tr(language, '关于您商品退换处理的跟进说明', 'Update on Your Product Return / Exchange', 'Kemas Kini Pemulangan / Pertukaran Produk'),
            message: tr(
              language,
              '[顾客名字] 您好：\n\n很抱歉您购买的 [商品名称] 出现问题。请携带商品及购物小票（或会员订单记录）前往收银台，我们的工作人员会按门店售后标准协助您更换或处理。\n\n如有疑问欢迎提前联系我们。\n[你的名字]',
              'Hi [Customer Name],\n\nI am sorry about the issue with your [Product Name]. Please bring the item and your receipt to our customer counter so we can help with an exchange or review.\n\nThank you,\n[Your Name]',
              'Hai [Nama Pelanggan],\n\nMaaf atas isu pada [Nama Produk] anda. Sila bawa barangan bersama resit ke kaunter khidmat pelanggan supaya kami dapat bantu urusan pertukaran atau semakan.\n\nTerima kasih,\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '提前告知需要带齐什么凭证（商品+小票），省去顾客白跑一趟。',
              'Tells the customer clearly what to bring so the visit goes smoothly.',
              'Menyatakan dokumen yang perlu dibawa dengan jelas.',
            ),
          },
        },
        professional: {
          short: {
            subject: tr(language, '客诉与售后流程说明', 'Store policy recovery', 'Penyelesaian mengikut polisi'),
            message: tr(
              language,
              '非常理解您的心情，也感谢您及时向我们反映。关于这件商品的问题，我现在先为您核查同款换货；若您需要特例审批或退款，我立即请店长过来协助解决。',
              'I understand why that is frustrating, and thank you for letting us know. I can check for a replacement right away, or bring my store supervisor over immediately to review a refund under store policy.',
              'Saya faham perkara ini mengecewakan dan terima kasih kerana memaklumkan kami. Saya boleh semak stok gantian sekarang, atau panggil penyelia kedai untuk membantu kelulusan bayaran balik mengikut polisi.',
            ),
            whyItWorks: tr(
              language,
              '不把“不能办”硬生生丢给顾客，而是清晰转接有权限的主管。',
              'Avoids conflict by offering immediate escalation when approval is needed.',
              'Mengelakkan konflik dengan menawarkan bantuan penyelia jika perlu kelulusan.',
            ),
          },
          email: {
            subject: tr(language, '售后处理跟进：[订单/小票编号]', 'Customer Care Follow-Up: #[Receipt/Order]', 'Susulan Khidmat Pelanggan: #[No. Resit]'),
            message: tr(
              language,
              '尊敬的 [顾客名字]：\n\n再次为您在购买 [商品名称] 时遇到的不便致歉。我们已将情况记录给门店值班主管：\n- 核查结果：[确认属于可退换范围 / 可协助调换新品]\n- 办理时间与地点：[门店服务台]\n\n如有其他需要协助之处，欢迎随时回复。\n\n此致\n[你的名字]',
              'Dear [Customer Name],\n\nThank you for bringing your concern regarding [Product Name] to our attention. We have noted this with our store supervisor:\n- Resolution available: [Exchange / Refund review]\n- Counter hours: [Store hours]\n\nWe appreciate your patience.\n\nBest regards,\n[Your Name]',
              'Tuan/Puan [Nama Pelanggan],\n\nTerima kasih kerana memaklumkan isu berkaitan [Nama Produk]. Kami telah merekodkan perkara ini bersama penyelia kedai:\n- Pilihan penyelesaian: [Pertukaran / Semakan bayaran balik]\n- Kaunter bantuan: [Waktu operasi kedai]\n\nKami hargai kesabaran anda.\n\nYang benar,\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '有礼有节、遵循门店制度。',
              'Respectful and aligned with retail policy.',
              'Sopan dan selari dengan polisi kedai.',
            ),
          },
        },
      },
    },
    {
      id: 'retail_colleague_comm',
      label: tr(
        language,
        '与门店同事沟通查库存、换班或交接货架',
        'Communicate with store colleagues on stock or breaks',
        'Berkomunikasi dengan rakan sekerja tentang stok atau waktu rehat',
      ),
      description: tr(
        language,
        '请同事查仓库尺码、协调休息时间或交接未理完的货架区域',
        'Ask teammates calmly to check the stockroom, coordinate break times, or hand off restocking',
        'Minta rakan memeriksa stor, menyusun masa rehat, atau serah tugas menyusun rak',
      ),
      templates: {
        simple: {
          short: {
            subject: tr(language, '同事协作消息', 'Quick store check', 'Semakan kedai dengan rakan'),
            message: tr(
              language,
              'Hi [同事名字]，前面 [A区] 货架需要补 [商品]，但我现在收银台这边走不开。方便你先帮我查一下仓库有没有，或者等我理完这排再换你休息吗？',
              'Hi [Colleague Name], a customer is asking for [Item / Size] and I am on the register. Could you check the stockroom for one, or let me know when you want to take your break?',
              'Hai [Nama Rakan], pelanggan mencari [Barang / Saiz] tetapi saya di kaunter. Boleh tolong semak di stor sebentar, atau maklumkan bila anda mahu berehat?',
            ),
            whyItWorks: tr(
              language,
              '说清楚你在哪里、需要对方帮哪件事，协同最顺畅。',
              'States your station and the single check needed.',
              'Menyatakan kedudukan anda dan bantuan spesifik yang diperlukan.',
            ),
          },
          email: {
            subject: tr(language, '门店区交接备忘：[日期]', 'Floor Handoff Note: [Area/Date]', 'Nota Serah Tugas Rak: [Kawasan/Tarikh]'),
            message: tr(
              language,
              '[同事名字] 您好：\n\n我这班已完成 [区域1] 补货，[区域2] 的 [商品] 已经拆箱放到后台推车上，接下来交由你继续上架。如果有缺货价签我会标注在备忘单上。\n谢谢！\n[你的名字]',
              'Hi [Colleague Name],\n\nI finished restocking [Aisle 1]. The boxes for [Aisle 2] are ready on the trolley in the backroom for the afternoon shift. Noted two empty tags on the clipboard.\n\nThank you,\n[Your Name]',
              'Hai [Nama Rakan],\n\nSaya telah selesai menambah stok di [Lorong 1]. Kotak untuk [Lorong 2] sedia di atas troli stor untuk syif petang. Dua tag harga kosong telah dicatat.\n\nTerima kasih,\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '交代清楚哪些已完、推车在哪里，交接高效。',
              'Makes shift transitions smooth and predictable.',
              'Memudahkan pertukaran syif dengan maklumat lokasi yang tepat.',
            ),
          },
        },
        professional: {
          short: {
            subject: tr(language, '门店协作与交接', 'Floor coordination', 'Penyelarasan lantai kedai'),
            message: tr(
              language,
              'Hi [同事名字]，目前我在收银区协助顾客。如果方便的话，[区域] 的货架理货我可以等 [15 分钟后] 这波高峰过去再接手，这样可以吗？谢谢配合！',
              'Hi [Colleague Name], I am assisting customers at checkout right now. Would it work if I finish this line and switch to restocking [Section] in about 15 minutes?',
              'Hai [Nama Rakan], saya sedang membantu pelanggan di kaunter bayaran sekarang. Bolehkah saya selesaikan barisan ini dan sambung susun rak [Bahagian] dalam 15 minit lagi?',
            ),
            whyItWorks: tr(
              language,
              '先告知当前重点（顾客排队），再给出预计接手时间。',
              'Explains current priority and offers a concrete time window.',
              'Menerangkan keutamaan semasa dan memberi anggaran masa yang jelas.',
            ),
          },
          email: {
            subject: tr(language, '班次交接记录：[日期/区域]', 'Shift Handoff Summary: [Date/Section]', 'Ringkasan Serah Syif: [Tarikh/Bahagian]'),
            message: tr(
              language,
              '[团队/同事名字] 您好：\n\n今日班次结束前交接摘要如下：\n- 已补货完成区域：[区域]\n- 待补充/缺货单品：[品名]\n- 价签与展示异常：[无 / 具体位置]\n\n请下一班同事查收，如有问题随时沟通。\n\n[你的名字]',
              'Hi [Team / Colleague],\n\nShift handoff summary before sign-off:\n- Restocked sections: [Sections]\n- Low / out-of-stock SKUs: [Items]\n- Display / price-tag notes: [Notes]\n\nHave a great shift ahead!\n\n[Your Name]',
              'Hai [Pasukan / Rakan],\n\nRingkasan serah syif sebelum tamat tugas:\n- Bahagian siap ditambah stok: [Bahagian]\n- Item stok rendah / habis: [Item]\n- Nota paparan / tanda harga: [Nota]\n\nSelamat bertugas!\n\n[Nama Anda]',
            ),
            whyItWorks: tr(
              language,
              '结构清晰，避免交接漏掉缺货信息。',
              'Consistent checklist format prevents missed restock items.',
              'Format senarai semak memastikan tiada stok tertinggal.',
            ),
          },
        },
      },
    },
  ];
}

function getCustomOrGeneralCommScenarios(
  ctx: ResolvedWorkplaceJobContext,
  language: Language,
): LocalizedCommScenarioItem[] {
  const roleName = ctx.jobTitle;
  const duty = ctx.responsibilities[0] || tr(language, '日常工作任务', 'daily work tasks', 'tugasan harian');
  const toolOrSkill =
    ctx.tools[0] || ctx.technicalSkills[0] || tr(language, '相关工具或流程', 'the standard procedure', 'prosedur kerja');

  return [
    {
      id: 'custom_clarify_supervisor',
      label: tr(
        language,
        `向主管确认「${roleName}」任务要求`,
        `Ask supervisor for clarification (${roleName})`,
        `Minta pengesahan tugas daripada penyelia (${roleName})`,
      ),
      description: tr(
        language,
        `不确定「${duty}」的完成顺序或期望标准时使用`,
        `Use when verifying steps, priorities, or expectations for ${duty}`,
        `Gunakan untuk memastikan langkah, keutamaan, atau hasil bagi ${duty}`,
      ),
      templates: {
        simple: {
          short: {
            subject: tr(language, '确认工作要求', 'Quick check on task', 'Semak tugas'),
            message: tr(
              language,
              `Hi [主管名字]，我正在准备开始处理 [任务/${duty}]。我想确认一下：我需要先完成 [部分A] 吗？希望今天几点前准备好呢？谢谢！`,
              `Hi [Supervisor Name], I am starting [${duty}]. Should I finish [Part A] first, and what time would you like it ready? Thank you!`,
              `Hai [Nama Penyelia], saya akan memulakan [${duty}]. Perlukah saya siapkan [Bahagian A] dahulu, dan pukul berapa perlu siap? Terima kasih!`,
            ),
            whyItWorks: tr(
              language,
              '简短直接，只问最关键的顺序与时间。',
              'Short, polite, and confirms order plus deadline.',
              'Ringkas, sopan, dan mengesahkan urutan serta masa akhir.',
            ),
          },
          email: {
            subject: tr(language, `确认 [${roleName}] 任务细节`, `Quick Clarification: ${duty}`, `Pengesahan Ringkas: ${duty}`),
            message: tr(
              language,
              `[主管名字] 您好：\n\n我正在准备推进 [${duty}]。为了确保一次做对，想和您确认两点：\n1. 第一步重点是先做 [部分A] 吗？\n2. 预期完成时间是什么时候？\n\n谢谢您的指导！\n[你的名字]`,
              `Hi [Supervisor Name],\n\nI am getting started on [${duty}]. Could you confirm two quick details so I follow the right steps?\n1. Should I focus on [Part A] first?\n2. When would you like this completed?\n\nThank you,\n[Your Name]`,
              `Hai [Nama Penyelia],\n\nSaya sedang memulakan [${duty}]. Boleh saya sahkan dua perkara?\n1. Perlukah saya utamakan [Bahagian A] dahulu?\n2. Bilakah masa akhir tugasan ini?\n\nTerima kasih,\n[Nama Anda]`,
            ),
            whyItWorks: tr(
              language,
              '分点提问，降低阅读压力。',
              'Numbered questions are quick to answer.',
              'Soalan bernombor mudah dijawab dengan cepat.',
            ),
          },
        },
        professional: {
          short: {
            subject: tr(language, '工作标准与截止时间确认', 'Confirming scope & deadline', 'Pengesahan skop & masa'),
            message: tr(
              language,
              `Hi [主管名字]，已收到 [${duty}] 的安排。在开始前，想向您确认一下具体标准和预计交付时间，方便我按优先顺序安排工作，谢谢！`,
              `Hi [Supervisor Name], thank you for assigning [${duty}]. Before I start, could you confirm the expected standard and target completion time so I stay aligned?`,
              `Hai [Nama Penyelia], terima kasih atas tugasan [${duty}]. Sebelum bermula, boleh sahkan standard yang dikehendaki dan masa siap sasaran?`,
            ),
            whyItWorks: tr(
              language,
              '礼貌专业，重点放在对齐要求上。',
              'Clear, calm, and focused on getting things right.',
              'Jelas, tenang, dan menumpukan ketepatan kerja.',
            ),
          },
          email: {
            subject: tr(language, `执行细节确认：[${roleName}] - ${duty}`, `Confirmation of Details: ${duty}`, `Pengesahan Butiran: ${duty}`),
            message: tr(
              language,
              `[主管名字] 您好：\n\n感谢您安排 [${duty}]。为确保最终结果符合团队标准，我想确认以下两点：\n1. 主要参考标准或 [${toolOrSkill}] 要求是什么？\n2. 目标完成时间是 [日期/时间] 吗？\n\n确认后我将立即按步骤推进。感谢支持！\n\n此致\n[你的名字]`,
              `Dear [Supervisor Name],\n\nThank you for outlining [${duty}]. Before proceeding, could you kindly confirm:\n1. Whether there is a specific standard or checklist for [${toolOrSkill}].\n2. Your target completion time.\n\nOnce confirmed, I will complete it step by step.\n\nBest regards,\n[Your Name]`,
              `Salam sejahtera [Nama Penyelia],\n\nTerima kasih kerana berkongsi tugasan [${duty}]. Mohon pengesahan bagi:\n1. Sama ada terdapat panduan khusus untuk [${toolOrSkill}].\n2. Masa siap yang disasarkan.\n\nSetelah disahkan, saya akan melaksanakannya langkah demi langkah.\n\nYang benar,\n[Nama Anda]`,
            ),
            whyItWorks: tr(
              language,
              '条理分明，适用于任何行业的工作确认。',
              'Clear and adaptable across everyday workplace roles.',
              'Teratur dan sesuai untuk pelbagai bidang pekerjaan.',
            ),
          },
        },
      },
    },
    {
      id: 'custom_ask_colleague',
      label: tr(
        language,
        '向同事请教不熟悉的步骤或工具',
        'Ask a colleague for help on a task',
        'Minta bantuan rakan sekerja untuk sesuatu tugas',
      ),
      description: tr(
        language,
        `第一次负责「${toolOrSkill}」或想确认流程时，得体地寻求协助`,
        `Politely ask for a quick example or walkthrough with ${toolOrSkill}`,
        `Minta contoh atau tunjuk ajar ringkas tentang ${toolOrSkill} dengan sopan`,
      ),
      templates: {
        simple: {
          short: {
            subject: tr(language, '请教工作步骤', 'Quick question on task', 'Soalan ringkas tugasan'),
            message: tr(
              language,
              `Hi [同事名字]，我第一次独立处理 [${toolOrSkill}]，想确认一下 [具体哪一步] 应该怎么操作。你有空时能简单教我或发我参考例子吗？谢谢！`,
              `Hi [Colleague Name], this is my first time handling [${toolOrSkill}]. Could you quickly show me or share an example for [Specific Step]? Thank you!`,
              `Hai [Nama Rakan], ini kali pertama saya mengendalikan [${toolOrSkill}]. Boleh tunjukkan sebentar atau kongsi contoh untuk [Langkah Tertentu]? Terima kasih!`,
            ),
            whyItWorks: tr(
              language,
              '指明是哪一步卡住，同事能最快帮上忙。',
              'Points to the exact step so your colleague can help quickly.',
              'Menunjukkan langkah tepat yang memerlukan bantuan.',
            ),
          },
          email: {
            subject: tr(language, `请教 [${toolOrSkill}] 的操作参考`, `Question on ${toolOrSkill}`, `Soalan tentang ${toolOrSkill}`),
            message: tr(
              language,
              `[同事名字] 您好：\n\n我目前正在学习完成 [${duty}]。前面部分我已经准备好，只在 [${toolOrSkill}] 这一步想确认一下正确做法。\n\n请问有示例模板或简单文字步骤可供我对照吗？感谢帮忙！\n[你的名字]`,
              `Hi [Colleague Name],\n\nI am learning how to complete [${duty}]. I finished the first part and just want to check [${toolOrSkill}] so I do it correctly.\n\nIs there a sample or short checklist I could follow? Thank you for your help!\n\n[Your Name]`,
              `Hai [Nama Rakan],\n\nSaya sedang mempelajari tugasan [${duty}]. Saya cuma ingin sahkan bahagian [${toolOrSkill}] supaya tepat.\n\nAdakah contoh atau senarai semak ringkas yang boleh saya ikuti? Terima kasih!\n\n[Nama Anda]`,
            ),
            whyItWorks: tr(
              language,
              '先说明自己做了准备，再请求参考，让人很乐意协助。',
              'Shows initiative first and asks politely for a guide.',
              'Menunjukkan usaha awal sebelum meminta panduan.',
            ),
          },
        },
        professional: {
          short: {
            subject: tr(language, '流程确认请教', 'Quick walkthrough request', 'Permohonan tunjuk ajar ringkas'),
            message: tr(
              language,
              `Hi [同事名字]，首次负责 [${duty}]，我想就 [${toolOrSkill}] 的标准流程向您请教 5 分钟，确保操作无误。您方便什么时候联系？谢谢！`,
              `Hi [Colleague Name], as this is my first time handling [${duty}], could I borrow 5 minutes or view a reference guide for [${toolOrSkill}] to make sure I follow our team standard?`,
              `Hai [Nama Rakan], memandangkan ini kali pertama saya menguruskan [${duty}], boleh saya pinjam 5 minit atau rujuk panduan untuk [${toolOrSkill}] mengikut standard pasukan?`,
            ),
            whyItWorks: tr(
              language,
              '给出大概时长（5分钟），尊重同事的时间安排。',
              'Respects your colleague’s schedule by noting a 5-minute check.',
              'Menghormati masa rakan dengan menyatakan semakan ringkas 5 minit.',
            ),
          },
          email: {
            subject: tr(language, `请教与流程确认：${duty}`, `Request for Guidance: ${duty}`, `Permohonan Bimbingan: ${duty}`),
            message: tr(
              language,
              `[同事名字] 您好：\n\n这是我第一次负责 [${duty}]。我已先整理好基本步骤，但在 [${toolOrSkill}] 环节想请您帮忙把关确认一下标准做法。\n\n方便时请发送相关指南，或告知何时方便简单说明。非常感谢！\n\n此致\n[你的名字]`,
              `Hi [Colleague Name],\n\nI am taking on [${duty}] for the first time. I reviewed our initial notes and would appreciate brief confirmation on how we handle [${toolOrSkill}].\n\nPlease share any checklist if available, or let me know a good time for a short walkthrough.\n\nBest regards,\n[Your Name]`,
              `Salam sejahtera [Nama Rakan],\n\nIni kali pertama saya menguruskan [${duty}]. Saya telah menyemak nota awal dan menghargai pengesahan ringkas tentang [${toolOrSkill}].\n\nSila kongsikan senarai semak jika ada, atau maklumkan masa yang sesuai.\n\nYang benar,\n[Nama Anda]`,
            ),
            whyItWorks: tr(
              language,
              '真诚稳重，同时提供书面和口头两种求助方式。',
              'Offers either written notes or a brief chat, matching different communication preferences.',
              'Memberi pilihan panduan bertulis atau penerangan lisan.',
            ),
          },
        },
      },
    },
    {
      id: 'custom_report_issue',
      label: tr(
        language,
        '冷静汇报工作中遇到的问题或突发状况',
        'Report a workplace issue or delay calmly',
        'Laporkan masalah kerja atau kelewatan dengan tenang',
      ),
      description: tr(
        language,
        '发现物品损坏、资料有误或任务遇到障碍时，客观清晰同步给负责人',
        'Share factual details and any immediate safe action taken when something goes wrong',
        'Kongsi fakta situasi dan tindakan awal apabila menghadapi masalah di tempat kerja',
      ),
      templates: {
        simple: {
          short: {
            subject: tr(language, '同步遇到的情况', 'Heads-up on an issue', 'Makluman satu isu'),
            message: tr(
              language,
              `Hi [主管/同事名字]，我在做 [${duty}] 时遇到一个情况：[具体问题]。我目前先做了 [已做的处理]，请问接下来我应该怎么处理？`,
              `Hi [Name], while working on [${duty}], I ran into an issue: [What Happened]. Here is what I checked so far: [Action Taken]. What should I do next?`,
              `Hai [Nama], semasa melakukan [${duty}], saya menghadapi satu isu: [Apa Berlaku]. Ini yang telah saya semak: [Tindakan]. Apa langkah seterusnya?`,
            ),
            whyItWorks: tr(
              language,
              '讲事实、讲已检查的步骤，然后问下一步，不慌乱。',
              'Shares facts, what was checked, and asks one clear next question.',
              'Menyatakan fakta dan langkah semakan tanpa panik.',
            ),
          },
          email: {
            subject: tr(language, `情况同步：[${duty}] 遇到问题`, `Issue Update: ${duty}`, `Makluman Isu: ${duty}`),
            message: tr(
              language,
              `[主管名字] 您好：\n\n向您汇报在 [${duty}] 过程中遇到的问题：\n- 发生了什么：[事实描述]\n- 目前影响：[受影响的部分]\n- 我已检查：[已尝试的动作]\n\n请问建议如何调整处理？谢谢！\n[你的名字]`,
              `Hi [Supervisor Name],\n\nI want to let you know about an issue during [${duty}]:\n- What happened: [Factual summary]\n- Current impact: [What is paused/affected]\n- What I checked: [Steps taken]\n\nPlease let me know how you would like me to proceed.\n\nThank you,\n[Your Name]`,
              `Hai [Nama Penyelia],\n\nSaya ingin memaklumkan isu semasa melaksanakan [${duty}]:\n- Apa berlaku: [Ringkasan fakta]\n- Kesan semasa: [Bahagian terjejas]\n- Semakan saya: [Langkah telah diambil]\n\nSila maklumkan langkah seterusnya.\n\nTerima kasih,\n[Nama Anda]`,
            ),
            whyItWorks: tr(
              language,
              '分条记录现场情况，让人立刻掌握全貌。',
              'Clean bullet summary makes troubleshooting easy.',
              'Senarai berstruktur memudahkan penyelesaian segera.',
            ),
          },
        },
        professional: {
          short: {
            subject: tr(language, '问题报备与处理建议', 'Issue flag and next steps', 'Laporan isu dan langkah susulan'),
            message: tr(
              language,
              `Hi [主管名字]，提前同步一下：[${duty}] 遇到 [具体异常]，可能影响原定时间。我已暂做 [防护措施]，方便时请指示下一步安排。`,
              `Hi [Supervisor Name], quick heads-up: [${duty}] hit [Specific Issue], which may affect timing. I have taken [Safe Step] in the meantime—please advise on next steps.`,
              `Hai [Nama Penyelia], makluman awal: [${duty}] menghadapi [Isu Tertentu] dan mungkin menjejaskan masa. Saya telah ambil [Langkah Selamat] buat masa ini—mohon arahan seterusnya.`,
            ),
            whyItWorks: tr(
              language,
              '尽早预警并说明已完成的安全动作，体现高度可靠性。',
              'Flags risk early while keeping things calm and constructive.',
              'Memberi amaran awal secara tenang dan membina.',
            ),
          },
          email: {
            subject: tr(language, `运营/任务异常汇报：${duty}`, `Operational Issue Report: ${duty}`, `Laporan Isu Kerja: ${duty}`),
            message: tr(
              language,
              `[主管名字] 您好：\n\n现向您汇报在执行 [${roleName}] 相关任务（${duty}）时发现的问题：\n- 问题说明：[客观描述]\n- 当前状态：[等待确认/已采取安全临时处理]\n\n如需要调整今日优先级，我将全力配合。\n\n此致\n[你的名字]`,
              `Dear [Supervisor Name],\n\nI am writing to report an issue noticed during my [${roleName}] duties (${duty}):\n- Observation: [Factual detail]\n- Current status: [Temporary safeguard taken]\n\nPlease advise if you would like me to switch priorities while this is resolved.\n\nBest regards,\n[Your Name]`,
              `Salam sejahtera [Nama Penyelia],\n\nSaya melaporkan satu isu semasa tugas [${roleName}] (${duty}):\n- Pemerhatian: [Butiran fakta]\n- Status semasa: [Tindakan sementara diambil]\n\nSila maklumkan jika saya perlu menukar keutamaan tugas buat sementara waktu.\n\nYang benar,\n[Nama Anda]`,
            ),
            whyItWorks: tr(
              language,
              '客观陈述并主动询问是否调整顺序，非常稳重。',
              'Factual and ready to adapt priorities calmly.',
              'Berfakta dan bersedia menyelaraskan keutamaan dengan tenang.',
            ),
          },
        },
      },
    },
    {
      id: 'custom_client_comm',
      label: tr(
        language,
        '礼貌回应客户、同事或访客的询问与反馈',
        'Respond politely to a customer, client, or colleague question',
        'Jawab pertanyaan atau maklum balas pelanggan/rakan dengan sopan',
      ),
      description: tr(
        language,
        '不知道某题答案或遇到对方不满时，保持礼貌并给出明确跟进方式',
        'Stay calm when someone is unsure or unhappy, and explain what you can check right away',
        'Kekal tenang apabila seseorang bertanya atau tidak berpuas hati, dan nyatakan tindakan anda',
      ),
      templates: {
        simple: {
          short: {
            subject: tr(language, '礼貌回应询问', 'Polite response', 'Jawapan sopan'),
            message: tr(
              language,
              '您好！谢谢您告诉我这个情况。关于这一点我先帮您向负责人确认准确信息，大概 [5 分钟 / 今天下班前] 回复您，可以吗？',
              'Hello! Thank you for asking about this. Let me double-check the exact answer with my supervisor so I give you the right information—it will take just [a few minutes / until 3 PM].',
              'Hai! Terima kasih kerana bertanya. Izinkan saya semak jawapan tepat bersama penyelia supaya tidak tersilap—saya akan maklumkan dalam [beberapa minit / sebelum 3 petang].',
            ),
            whyItWorks: tr(
              language,
              '不瞎猜乱答，诚恳告诉对方你在帮他核对准确答案，非常加分。',
              'Never guesses; promises an accurate check with a clear wait time.',
              'Tidak meneka jawapan dan memberi jangkaan masa semakan yang jelas.',
            ),
          },
          email: {
            subject: tr(language, '回复您的咨询与跟进说明', 'Follow-Up on Your Question', 'Susulan Pertanyaan Anda'),
            message: tr(
              language,
              `[对方名字] 您好：\n\n感谢您关于 [${duty}] 的询问。我已记录您的问题并正在核实细节，确认好后会在 [时间] 前给您准确答复。\n\n谢谢您的耐心！\n[你的名字]`,
              `Hi [Name],\n\nThank you for reaching out regarding [${duty}]. I am confirming the exact details with our team and will reply accurately by [Time].\n\nThank you for your patience,\n[Your Name]`,
              `Hai [Nama],\n\nTerima kasih kerana menghubungi kami mengenai [${duty}]. Saya sedang mengesahkan butiran tepat dengan pasukan kami dan akan membalas sebelum [Masa].\n\nTerima kasih atas kesabaran anda,\n[Nama Anda]`,
            ),
            whyItWorks: tr(
              language,
              '礼貌承接询问并明确回复时间点。',
              'Reassuring and clear about when the follow-up arrives.',
              'Memberi keyakinan dengan masa maklum balas yang pasti.',
            ),
          },
        },
        professional: {
          short: {
            subject: tr(language, '专业回复与跟进', 'Customer/team follow-up', 'Susulan pertanyaan'),
            message: tr(
              language,
              '您好，非常感谢您的反馈与理解。为了确保给您提供准确无误的答复，我先核对一下最新安排，确认后立即向您同步结果。',
              'Hello, thank you for sharing that concern. To ensure you receive the most accurate information, I will verify this right away and follow up with you promptly.',
              'Salam sejahtera, terima kasih atas maklum balas anda. Bagi memastikan anda mendapat maklumat yang tepat, saya akan semak segera dan susul semula dengan jawapan penuh.',
            ),
            whyItWorks: tr(
              language,
              '把“先去问一下”表达得既专业又让人放心。',
              'Frames double-checking as a mark of accuracy and care.',
              'Menunjukkan semakan semula sebagai tanda ketelitian.',
            ),
          },
          email: {
            subject: tr(language, `回复：关于 ${roleName} 相关服务与事项`, `Follow-Up Regarding Your Inquiry`, `Susulan Pertanyaan Anda`),
            message: tr(
              language,
              `尊敬的 [对方名字]：\n\n感谢您的来信与耐心等待。针对您询问的事项，现为您跟进确认如下：\n- 核实结果：[准确答复]\n- 下一步安排：[具体步骤]\n\n如仍有需要进一步协助之处，请随时联系我。\n\n此致\n[你的名字]`,
              `Dear [Name],\n\nThank you for your patience. Following up on your inquiry:\n- Verified answer: [Clear Details]\n- Next step: [Action / Timeline]\n\nPlease let me know if there is anything else I can assist with.\n\nBest regards,\n[Your Name]`,
              `Tuan/Puan [Nama],\n\nTerima kasih atas kesabaran anda. Berikut ialah susulan bagi pertanyaan anda:\n- Jawapan disahkan: [Butiran Jelas]\n- Langkah seterusnya: [Tindakan / Masa]\n\nSila maklumkan jika ada perkara lain yang boleh dibantu.\n\nYang benar,\n[Nama Anda]`,
            ),
            whyItWorks: tr(
              language,
              '格式简洁正式，适用于各类对外与对内沟通。',
              'Clean follow-up structure suitable for internal or external replies.',
              'Struktur susulan yang kemas untuk pihak dalaman atau luaran.',
            ),
          },
        },
      },
    },
  ];
}

export function getBaselineCommScenarios(
  ctx: ResolvedWorkplaceJobContext,
  language: Language,
): LocalizedCommScenarioItem[] {
  if (ctx.industryId === 'food_beverage') {
    return getFoodBeverageCommScenarios(language);
  }
  if (ctx.industryId === 'administration') {
    return getAdminCommScenarios(language);
  }
  if (ctx.industryId === 'retail') {
    return getRetailCommScenarios(language);
  }
  if (ctx.industryId === 'it') {
    return WORKPLACE_COMM_SCENARIOS.map((sc) => ({
      id: sc.id,
      label: sc.label[language],
      description: sc.description[language],
      templates: sc.templates[language],
    }));
  }
  return getCustomOrGeneralCommScenarios(ctx, language);
}

// ---------- BASELINE SIMULATOR SCENARIOS BY INDUSTRY / ROLE ----------

function getFoodBeverageSimScenarios(language: Language): LocalizedSimScenarioItem[] {
  return [
    {
      id: 'sim_barista_wrong_order',
      title: tr(
        language,
        '情景 1：顾客反映收到的咖啡订单做错了',
        'Scenario 1: A customer says their coffee order is incorrect',
        'Situasi 1: Pelanggan memberitahu pesanan kopi mereka salah',
      ),
      situation: tr(
        language,
        '一位顾客端着刚拿到的饮品走回吧台说：“不好意思，我点的是热燕麦拿铁，但这杯好像是冰美式。”这时后面还有两人在排队。你会怎么处理？',
        'A customer says their coffee order is incorrect ("I asked for a hot oat latte, but this is iced black coffee"). Two other customers are waiting in line. What would you do?',
        'Seorang pelanggan berkata pesanan kopinya salah ("Saya pesan oat latte panas, tetapi ini kopi hitam sejuk"). Ada dua pelanggan lagi sedang beratur. Apakah yang anda akan lakukan?',
      ),
      options: [
        {
          id: 'opt_a',
          label: tr(
            language,
            '冷静致歉，先核对小票上的正确饮品，立刻在吧台重做一杯并告知大概等 2 分钟',
            'Apologize calmly, check the ticket, remake the hot oat latte right away, and give a clear 2-minute wait time',
            'Mohon maaf dengan tenang, semak resit, bancuh semula oat latte panas segera, dan beri jangkaan masa 2 minit',
          ),
          feedback: {
            validationNote: tr(
              language,
              '非常得体且稳妥的处理方式！先承认并解决客人当下的需要，能立刻缓解尴尬与排队压力。',
              'Calm, helpful, and professional! Fixing the drink right away with a clear wait time reassures the customer without panic.',
              'Tindakan yang sangat tenang dan profesional! Membaiki pesanan segera dengan jangkaan masa jelas menenangkan pelanggan.',
            ),
            practicalEffects: tr(
              language,
              '顾客会感到被认真对待，并安心在旁边等待新做好的一杯。',
              'The customer feels respected and waits calmly while you remake the right drink.',
              'Pelanggan berasa dihargai dan menunggu dengan tenang.',
            ),
            suggestedPhrase: tr(
              language,
              '“非常抱歉拿错了！我刚刚核对好了，我现在立刻为您重做一杯热燕麦拿铁，大概 2 分钟就好，谢谢您告诉我。”',
              '"I am so sorry about the mix-up! I checked your order and will make your hot oat latte right now—it will be ready in about 2 minutes."',
              '"Maaf atas kesilapan ini! Saya sudah semak pesanan dan akan sediakan oat latte panas anda sekarang—siap dalam 2 minit."',
            ),
            nextSteps: [
              tr(language, '把错的那杯移开，避免再次混淆', 'Move the wrong cup aside so it is not mixed up again', 'Alihkan cawan yang salah supaya tidak tertukar lagi'),
              tr(language, '出杯时大声/清晰复述一遍“热燕麦拿铁”再递给客人', 'Say "Hot oat latte" clearly when handing over the new cup', 'Sebut "Oat latte panas" dengan jelas semasa menyerahkan cawan baharu'),
            ],
          },
        },
        {
          id: 'opt_b',
          label: tr(
            language,
            '如果同时排队人很多，立刻礼貌请旁边的同事接手点单，自己专注把错单重做完',
            'If the line is growing, ask a colleague to take the register while you focus calmly on remaking the drink',
            'Jika barisan panjang, minta rakan menjaga kaunter sementara anda fokus membancuh semula pesanan',
          ),
          feedback: {
            validationNote: tr(
              language,
              '懂得在人手紧张时拆分任务与求助同事，是很好的节奏控制能力。',
              'Smart teamwork! Splitting counter duty and drink prep keeps one task in front of you at a time.',
              'Kerjasama yang bijak! Membahagikan tugas kaunter dan bar membantu anda fokus pada satu perkara sahaja.',
            ),
            practicalEffects: tr(
              language,
              '排队的顾客不会一直干等，你也能集中注意力不把第二杯做错。',
              'The line keeps moving smoothly and you avoid making a second mistake under rush pressure.',
              'Barisan pelanggan terus bergerak lancar dan anda kekal fokus.',
            ),
            suggestedPhrase: tr(
              language,
              '“Hi [同事]，我需要重做一杯客人的热燕麦拿铁，方便你先帮我收一下后面两位客人的单吗？”',
              '"Hi [Colleague], I am remaking a hot oat latte right now—could you take the next two orders at the register?"',
              '"Hai [Rakan], saya perlu buat semula satu oat latte panas—boleh bantu ambil dua pesanan seterusnya di kaunter?"',
            ),
            nextSteps: [
              tr(language, '先安抚客人“马上重做”，再转头请同事接手', 'Reassure the customer first, then ask your teammate calmly', 'Tenangkan pelanggan dahulu, kemudian minta bantuan rakan dengan tenang'),
              tr(language, '做好后再把节奏接回来', 'Check back in with your teammate once the cup is handed over', 'Semak semula dengan rakan selepas minuman diserahkan'),
            ],
          },
        },
        {
          id: 'opt_c',
          label: tr(
            language,
            '紧张不知所措，低头不说话或者直接告诉客人“这杯是刚才你自己点的”',
            'Freeze up silently or argue that the customer ordered it wrong',
            'Terdiam kaku atau berhujah bahawa pelanggan sendiri yang tersalah pesan',
          ),
          feedback: {
            validationNote: tr(
              language,
              '遇到突如其来的指正感到紧张是很自然的反应。不过当场争辩谁对谁错容易让顾客更生气，用固定短句回应最能帮自己减压。',
              'Feeling flustered when a mistake happens is very normal. Arguing over who misheard usually raises tension, whereas a short reset script keeps you safe and calm.',
              'Rasa gementar apabila berlaku kesilapan adalah normal. Namun berhujah biasanya memanjangkan isu, sedangkan ayat ringkas membantu menenangkan keadaan.',
            ),
            practicalEffects: tr(
              language,
              '如果一直争论，后面排队的人也会受到影响；直接提供重做是最快结束尴尬的方法。',
              'Debating slows down the line; offering a calm remake resolves it in seconds.',
              'Berhujah melambatkan barisan; menawarkan penggantian segera menyelesaikan masalah dengan cepat.',
            ),
            suggestedPhrase: tr(
              language,
              '记住这句万能安全句：“抱歉，我立刻帮您重做对的那一杯，请稍等 2 分钟。”',
              'Keep this safe script ready: "I am sorry about that—let me remake the right drink for you right now."',
              'Gunakan ayat mudah ini: "Maaf atas kesilapan itu—saya buatkan semula minuman yang betul sekarang ya."',
            ),
            nextSteps: [
              tr(language, '提前在「职场沟通助手」里保存一句致歉重做句式', 'Save the remake script in the Communication Helper for busy shifts', 'Simpan skrip ganti pesanan daripada Pembantu Komunikasi'),
              tr(language, '如果不确定怎么算钱或退换，直接请值班领班过来帮忙', 'If unsure about refunds, calmly call your shift lead', 'Jika tidak pasti tentang bayaran balik, panggil penyelia syif dengan tenang'),
            ],
          },
        },
      ],
    },
    {
      id: 'sim_barista_unfamiliar_drink',
      title: tr(
        language,
        '情景 2：客人点了一款你不熟悉做法的新品或特调',
        'Scenario 2: A customer orders a seasonal drink you have not made yet',
        'Situasi 2: Pelanggan memesan minuman bermusim yang belum pernah anda buat',
      ),
      situation: tr(
        language,
        '今天推出了冬季限定特调饮品，一位客人刚点了这款饮品并加了额外糖浆，但你还不确定比例和制作顺序。',
        'A customer orders a new seasonal drink with extra syrup, and you are not 100% sure of the exact recipe steps or pump counts yet.',
        'Pelanggan memesan minuman bermusim baharu bersama sirap tambahan, dan anda belum pasti sukatan serta urutan penyediaan yang tepat.',
      ),
      options: [
        {
          id: 'opt_a',
          label: tr(
            language,
            '先看一眼吧台旁贴着的配方卡，如果不确定就直接向身边的领班或老同事确认 10 秒',
            'Check the recipe card by the machine, or ask a colleague/lead to confirm the steps quickly',
            'Semak kad resipi di mesin, atau tanya rakan/penyelia untuk pengesahan pantas',
          ),
          feedback: {
            validationNote: tr(
              language,
              '非常负责的做法！宁可花 10 秒看配方卡或问一句，也比凭感觉做错浪费材料要好。',
              'Responsible and smart! Taking 10 seconds to check the recipe card prevents wasted ingredients and wrong drinks.',
              'Sangat bertanggungjawab! Mengambil masa 10 saat menyemak kad resipi mengelakkan pembaziran dan kesilapan.',
            ),
            practicalEffects: tr(
              language,
              '饮品一次做对，你自己也会记住正确比例。',
              'The drink comes out consistent and you learn the recipe accurately.',
              'Minuman menepati piawai dan anda terus mengingati sukatannya.',
            ),
            suggestedPhrase: tr(
              language,
              '“Hi [领班]，这是我第一次做新品，请问这杯标准加几泵糖浆、先加奶还是先放浓缩？”',
              '"Hi [Lead], first time making this seasonal drink—just checking: is it 2 pumps of syrup before the milk?"',
              '"Hai [Penyelia], kali pertama saya buat minuman baharu ini—betulkah 2 pam sirap sebelum susu?"',
            ),
            nextSteps: [
              tr(language, '把配方卡贴在最顺眼的位置', 'Note where the laminated recipe cards are kept', 'Pastikan lokasi kad resipi untuk rujukan cepat'),
              tr(language, '做完后在心里默念一遍顺序加深记忆', 'Repeat the order once cleanly to remember it for next time', 'Ingat urutan langkah untuk pesanan seterusnya'),
            ],
          },
        },
        {
          id: 'opt_b',
          label: tr(
            language,
            '凭印象大概倒一些材料试试看',
            'Guess the syrup pumps and order of ingredients',
            'Meneka sukatan sirap dan urutan bahan',
          ),
          feedback: {
            validationNote: tr(
              language,
              '不想打扰同事的想法可以理解，不过新品口味标准固定，确认配方是完全正常的。',
              'Wanting to work independently makes sense, though every cafe expects staff to verify new drink recipes.',
              'Keinginan berdikari memang difahami, namun setiap kafe menggalakkan pekerja menyemak resipi baharu.',
            ),
            practicalEffects: tr(
              language,
              '猜错比例可能需要重做，反而增加时间压力。',
              'Guessing can lead to a remake and extra stress.',
              'Meneka boleh menyebabkan minuman perlu dibuat semula.',
            ),
            suggestedPhrase: tr(
              language,
              '试着说：“方便看一眼配方卡或请教您这杯有几泵糖浆吗？”',
              'Try: "Quick check on the recipe card—how many pumps go into a medium?"',
              'Cuba tanya: "Semak resipi sebentar—berapa pam sirap untuk saiz sederhana?"',
            ),
            nextSteps: [
              tr(language, '记住：核对配方是专业咖啡师的好习惯', 'Checking recipe cards is standard barista practice', 'Menyemak kad resipi ialah amalan barista yang baik'),
            ],
          },
        },
      ],
    },
    {
      id: 'sim_barista_busy_stock',
      title: tr(
        language,
        '情景 3：高峰期发现牛奶和外带杯只剩一点点',
        'Scenario 3: Milk and cups are running low during a busy rush',
        'Situasi 3: Stok susu dan cawan hampir habis semasa waktu sibuk',
      ),
      situation: tr(
        language,
        '中午高峰期，你正在做第 4 杯饮品，发现吧台下的常温牛奶只剩半盒、中号杯只剩 3 个，同时还有客人走进门准备点单。',
        'During lunch rush, you notice only half a carton of milk and 3 medium cups are left under the bar while new customers walk in.',
        'Pada waktu puncak tengah hari, anda perasan susu tinggal separuh kotak dan cawan sederhana tinggal 3 biji sahaja sedangkan pelanggan baharu sedang masuk.',
      ),
      options: [
        {
          id: 'opt_a',
          label: tr(
            language,
            '立刻发简短明确的请求请同事先帮忙从仓库/冷库拿一箱牛奶和一条杯子，自己继续做眼前这一杯',
            'Call or message a teammate clearly for one carton of milk and one sleeve of cups while finishing the current drink',
            'Minta bantuan rakan dengan jelas untuk mengambil sekotak susu dan satu pek cawan sementara anda siapkan minuman semasa',
          ),
          feedback: {
            validationNote: tr(
              language,
              '提前在彻底用完前叫补货，能避免后面客人点完单却没杯子装的尴尬！',
              'Calling for backup BEFORE hitting zero keeps service running smoothly without interrupting your current drink.',
              'Meminta tambah stok sebelum habis sepenuhnya memastikan operasi kaunter berjalan lancar.',
            ),
            practicalEffects: tr(
              language,
              '队友很快会把补给送到你手边，不用离开岗位。',
              'Your teammate brings restock smoothly without you leaving the espresso bar.',
              'Rakan anda menghantar stok terus ke stesen bar.',
            ),
            suggestedPhrase: tr(
              language,
              '“Hi [同事]，我这边还剩 3 个中杯和半盒牛奶，方便帮我拿一条中杯和两盒牛奶吗？谢谢！”',
              '"Hi [Name], I have 3 medium cups and half a milk carton left—could you grab a sleeve of cups and two milks when free?"',
              '"Hai [Nama], tinggal 3 cawan sederhana dan separuh susu—boleh tolong ambilkan satu pek cawan dan dua kotak susu?"',
            ),
            nextSteps: [
              tr(language, '把当前这杯做好交付后立刻补进柜台', 'Finish the current drink, then place the new stock cleanly', 'Siapkan minuman semasa dan susun stok baharu dengan kemas'),
            ],
          },
        },
      ],
    },
  ];
}

function getAdminSimScenarios(language: Language): LocalizedSimScenarioItem[] {
  return [
    {
      id: 'sim_admin_two_urgent_tasks',
      title: tr(
        language,
        '情景 1：主管同时交给你两项非常紧急的任务',
        'Scenario 1: Your supervisor assigns two urgent tasks at once',
        'Situasi 1: Penyelia memberi dua tugasan segera serentak',
      ),
      situation: tr(
        language,
        '下午 3 点，你的主管发来消息：“请在今天下班前把下周会议议程整理发给客户，另外还需要立刻把上个月所有发票编号核对汇总进 Excel。”两件事都需要认真核对，同时做让你感到不知道先做哪一个。你会如何回应？',
        'Your supervisor asks you to complete two urgent tasks at the same time (sending next week’s meeting agenda AND checking all invoice numbers in Excel before 5 PM). How would you respond?',
        'Penyelia anda meminta anda menyiapkan dua tugasan segera pada masa yang sama (menghantar agenda mesyuarat DAN menyemak semua nombor invois dalam Excel sebelum jam 5 petang). Bagaimana anda bertindak balas?',
      ),
      options: [
        {
          id: 'opt_a',
          label: tr(
            language,
            '把两件事写下来，发一条简短消息请主管确认哪一项是第一优先（#1），然后一次专心做完一件',
            'Write both down, ask your supervisor which task is #1 priority, and work on one calmly at a time',
            'Catat kedua-duanya, tanya penyelia mana keutamaan #1, dan siapkan satu demi satu dengan tenang',
          ),
          feedback: {
            validationNote: tr(
              language,
              '这是极佳的职场时间管理沟通！行政工作最怕两头赶工导致数字写错，提前确认顺序既稳妥又可靠。',
              'Smart and calm! Admin work needs accuracy. Confirming which task comes first protects quality and removes guesswork.',
              'Sangat bijak dan tenang! Kerja pentadbiran perlukan ketepatan. Mengesahkan urutan melindungi mutu kerja.',
            ),
            practicalEffects: tr(
              language,
              '主管会立刻告诉你“先发会议议程，发票明天上午再给也行”或“先核对发票”。',
              'Your supervisor gives a clear #1/#2 order so you can focus calmly without rushing.',
              'Penyelia akan menetapkan urutan #1 dan #2 yang jelas untuk anda.',
            ),
            suggestedPhrase: tr(
              language,
              '“收到！目前有 A（会议议程，约需 20 分钟）和 B（发票汇总核对，约需 45 分钟）。为了确保不出错并赶上下班时间，请问我先完成哪一项？”',
              '"Got it! I have A (meeting agenda, ~20 mins) and B (invoice check, ~45 mins). Which one should I prioritize first for today’s 5 PM deadline?"',
              '"Baik! Saya ada A (agenda mesyuarat, ~20 minit) dan B (semakan invois, ~45 minit). Mana satu yang patut saya utamakan dahulu sebelum jam 5 petang?"',
            ),
            nextSteps: [
              tr(language, '收到确认后先关闭不相关弹窗，专心做 #1', 'Close extra tabs and focus only on task #1 first', 'Fokus menyiapkan tugasan #1 dahulu tanpa gangguan'),
              tr(language, '做完 #1 发给主管后，立即开始 #2', 'Send #1 when done, then begin #2 smoothly', 'Hantar #1 selepas siap, kemudian teruskan #2'),
            ],
          },
        },
        {
          id: 'opt_b',
          label: tr(
            language,
            '估算每项所需时间，主动提出一个折中计划给主管确认（如先发议程草稿再对发票）',
            'Share rough time estimates and propose doing the shorter task first unless they prefer otherwise',
            'Kongsikan anggaran masa dan cadangkan menyiapkan tugas pendek dahulu melainkan penyelia memilih sebaliknya',
          ),
          feedback: {
            validationNote: tr(
              language,
              '附上时间估算非常专业，主管一看就知道你的真实负荷，更容易帮你做合理安排。',
              'Giving time estimates shows strong planning awareness and helps your supervisor set realistic expectations.',
              'Memberi anggaran masa menunjukkan perancangan yang baik dan memudahkan penyelia membuat keputusan.',
            ),
            practicalEffects: tr(
              language,
              '即使两件事都做不完，主管也会提前协调延后其中一项。',
              'Your supervisor sees the workload clearly and adjusts expectations early.',
              'Penyelia jelas dengan beban kerja dan dapat melaraskan masa lebih awal.',
            ),
            suggestedPhrase: tr(
              language,
              '“好的。会议议程大约 20 分钟可以发，发票核对预计要 1 小时。如果我先在 3:30 前发出议程，再全力对发票到 5 点，这样可以吗？”',
              '"Sure—the agenda takes ~20 mins and the invoice check ~1 hour. Would you like me to send the agenda by 3:30 PM first and then focus on the invoices?"',
              '"Baik—agenda mengambil ~20 minit dan semakan invois ~1 jam. Bolehkah saya hantar agenda pada 3:30 petang dahulu sebelum menyambung semakan invois?"',
            ),
            nextSteps: [
              tr(language, '把这两项加进你的「每日职场清单」', 'Add both tasks to your Daily Workplace Checklist', 'Masukkan kedua-duanya ke dalam Senarai Semak Harian'),
            ],
          },
        },
        {
          id: 'opt_c',
          label: tr(
            language,
            '不敢问主管，两份文件来回切换赶工导致可能出错',
            'Say nothing and switch back and forth in a rush',
            'Berdiam diri dan bertukar-tukar antara kedua-dua fail secara tergesa-gesa',
          ),
          feedback: {
            validationNote: tr(
              language,
              '不想让主管觉得自己动作慢是很常见的担心，不过主动问顺序其实是资深行政人员最常做的事。',
              'Worrying about looking slow is common, though confirming priorities is actually a sign of an organized admin assistant.',
              'Kebimbangan kelihatan perlahan itu biasa, tetapi mengesahkan keutamaan ialah tanda pekerja pentadbiran yang teratur.',
            ),
            practicalEffects: tr(
              language,
              '来回切换最容易把人名、金额或时间抄错，返工反而更花时间。',
              'Task-switching under rush pressure increases typos in dates or invoice numbers.',
              'Bertukar tugas secara tergesa meningkatkan risiko kesilapan menaip nombor atau tarikh.',
            ),
            suggestedPhrase: tr(
              language,
              '只需一句简单问法：“为了确保两项都不出错，请问您今天最急需先看到哪一份？”',
              'Use this simple line: "Just to make sure both are accurate, which one do you need on your desk first today?"',
              'Gunakan ayat mudah ini: "Untuk pastikan kedua-duanya tepat, yang manakah paling segera untuk anda hari ini?"',
            ),
            nextSteps: [
              tr(language, '记住：核对优先级能帮团队避免失误', 'Checking priority protects team accuracy', 'Semak keutamaan membantu mengekalkan ketepatan pasukan'),
            ],
          },
        },
      ],
    },
    {
      id: 'sim_admin_missing_info',
      title: tr(
        language,
        '情景 2：收到的申请表缺少日期和签名，但下午就要归档',
        'Scenario 2: A submitted form is missing dates and signatures before filing cutoff',
        'Situasi 2: Borang yang dihantar kurang tarikh dan tandatangan sebelum tarikh tutup',
      ),
      situation: tr(
        language,
        '同事发来一份需要今天归档的报销申请表，但你检查时发现“消费日期”和“部门签名”这两格是空白的。',
        'A colleague sends an expense claim form that needs to be filed today, but when you check it, two required fields (Receipt Date and Manager Signature) are blank.',
        'Rakan sekerja menghantar borang tuntutan untuk difailkan hari ini, tetapi anda perasan dua ruang wajib (Tarikh Resit dan Tandatangan Pengurus) masih kosong.',
      ),
      options: [
        {
          id: 'opt_a',
          label: tr(
            language,
            '礼貌发一条简短消息/邮件，编号列出缺哪两栏，并说明补齐时间以便今天顺利归档',
            'Send a polite short message listing the 2 exact missing fields and the cutoff time for today’s filing',
            'Hantar mesej sopan menyenaraikan 2 ruang tepat yang tertinggal serta masa tutup fail hari ini',
          ),
          feedback: {
            validationNote: tr(
              language,
              '清晰又没有指责语气！给出具体栏位名称，对方不用猜自己漏了哪里。',
              'Clear, helpful, and zero blame! Naming the exact blank boxes makes it easy for your colleague to fix quickly.',
              'Jelas dan sangat membantu! Menamakan ruang tepat memudahkan rakan melengkapkannya segera.',
            ),
            practicalEffects: tr(
              language,
              '同事能立刻补好回传给你，按时完成归档。',
              'Your colleague fills those 2 items right away and you file cleanly on time.',
              'Rakan anda terus melengkapkan 2 bahagian itu dan fail diproses tepat pada waktunya.',
            ),
            suggestedPhrase: tr(
              language,
              '“Hi [同事]，我已收到您的报销表，发现还差 1) 消费日期 与 2) 部门签名 两项。请问今天下午 4 点前方便补上发回我吗？这样就能帮您赶上今天归档啦！”',
              '"Hi [Name], thanks for sending the claim form! Before I file it today, two boxes are blank: 1) Receipt Date and 2) Manager Signature. Could you send an updated copy by 4 PM?"',
              '"Hai [Nama], terima kasih atas borang tuntutan! Sebelum saya failkan hari ini, dua ruang kosong: 1) Tarikh Resit dan 2) Tandatangan Pengurus. Boleh hantar salinan lengkap sebelum jam 4 petang?"',
            ),
            nextSteps: [
              tr(language, '把该表格标注为“等待补充信息”', 'Keep a simple note marking the form as "Awaiting update"', 'Catat borang sebagai "Menunggu kemas kini"'),
            ],
          },
        },
      ],
    },
    {
      id: 'sim_admin_confidential_doc',
      title: tr(
        language,
        '情景 3：有同事向你要一份你不确认他能否查看的内部文件',
        'Scenario 3: Someone requests a sensitive internal document you are unsure they can access',
        'Situasi 3: Seseorang meminta dokumen dalaman sensitif tanpa pengesahan akses',
      ),
      situation: tr(
        language,
        '另一个部门的同事发消息问你：“能把上个月员工考勤与薪资汇总表发我一份吗？我这边做表格要用。”你不确定他是否有查看这份资料的权限。',
        'A colleague from another team messages: "Can you send me last month’s staff attendance and payroll summary? I need it for a sheet." You are not sure if they are authorized to view it.',
        'Rakan dari jabatan lain menghantar mesej: "Boleh hantar ringkasan kehadiran dan gaji staf bulan lepas?" Anda tidak pasti sama ada mereka dibenarkan mengakses rekod tersebut.',
      ),
      options: [
        {
          id: 'opt_a',
          label: tr(
            language,
            '礼貌说明按公司规定需先向主管确认授权，获批后立刻发送给他',
            'Politely explain that company policy requires quick supervisor approval for staff records, then check with your supervisor',
            'Terangkan secara sopan bahawa polisi syarikat memerlukan pengesahan penyelia bagi rekod staf, kemudian rujuk penyelia anda',
          ),
          feedback: {
            validationNote: tr(
              language,
              '非常稳妥的安全意识！把拒绝或等待归因于“标准公司规定”，既保护隐私又不得罪同事。',
              'Great security awareness! Framing the pause around standard policy keeps you polite while protecting confidential data.',
              'Kesedaran keselamatan data yang sangat baik! Merujuk polisi standard menjaga hubungan baik sambil melindungi maklumat sulit.',
            ),
            practicalEffects: tr(
              language,
              '如果有权限，主管批准后你再发；如果不能看，主管会帮你处理。',
              'If approved, you share safely; if not, your supervisor handles the boundary.',
              'Jika diluluskan, anda hantar dengan selamat; jika tidak, penyelia akan menguruskannya.',
            ),
            suggestedPhrase: tr(
              language,
              '“Hi [同事]，收到您的请求。因为员工考勤与薪资属于内部保密资料，按规定我先向 [主管] 确认一下授权，确认可以后立刻发给您，谢谢理解！”',
              '"Hi [Name], thanks for reaching out. Since attendance and payroll summaries are confidential records, I am checking with [Supervisor] for quick sign-off first and will update you right after."',
              '"Hai [Nama], terima kasih kerana menghubungi. Memandangkan ringkasan gaji adalah rekod sulit, saya semak kelulusan [Penyelia] dahulu dan maklumkan anda segera."',
            ),
            nextSteps: [
              tr(language, '转发请求给你的主管简短确认', 'Send a 1-line check to your supervisor before sharing', 'Hantar semakan 1 baris kepada penyelia sebelum berkongsi'),
            ],
          },
        },
      ],
    },
  ];
}

function getRetailSimScenarios(language: Language): LocalizedSimScenarioItem[] {
  return [
    {
      id: 'sim_sales_unhappy_customer',
      title: tr(
        language,
        '情景 1：顾客对刚买到的商品不满意，来到柜台反馈',
        'Scenario 1: A customer is unhappy with a product',
        'Situasi 1: Pelanggan tidak berpuas hati dengan produk yang dibeli',
      ),
      situation: tr(
        language,
        '一位顾客拿着昨天买的商品回到门店，表情有些不满地说：“这件东西回家打开后发现有瑕疵／不好用，怎么会这样？”你会如何处理这种情况？',
        'A customer returns to the store holding an item they bought yesterday and says calmly but firmly: "I am unhappy with this product—it stopped working properly when I got home." How would you handle the situation?',
        'Seorang pelanggan kembali ke kedai membawa barangan yang dibeli semalam dan berkata dengan tegas: "Saya tidak berpuas hati dengan produk ini—ia rosak sebaik sahaja saya sampai di rumah." Bagaimana anda mengendalikannya?',
      ),
      options: [
        {
          id: 'opt_a',
          label: tr(
            language,
            '礼貌倾听并先致歉，请对方出示小票，说明可以为他换一件新品或请店长协助办理退货',
            'Listen calmly, apologize for the trouble, ask for the receipt, and offer an exchange or supervisor help for a refund',
            'Dengar dengan tenang, mohon maaf atas kesulitan, minta resit, dan tawarkan pertukaran atau bantuan penyelia untuk bayaran balik',
          ),
          feedback: {
            validationNote: tr(
              language,
              '冷静又周到的回应！先共情并把注意力放在门店允许的解决方案上，顾客情绪很快就会缓和下来。',
              'Calm and customer-focused! Listening first and offering clear store-policy options resolves complaints smoothly.',
              'Tenang dan fokus kepada penyelesaian! Mendengar dahulu serta memberi pilihan mengikut polisi menenangkan pelanggan.',
            ),
            practicalEffects: tr(
              language,
              '顾客会感受到门店愿意解决问题，并配合出示小票办理换货。',
              'The customer feels heard and shares their receipt so you can process an exchange.',
              'Pelanggan berasa didengari dan terus mengemukakan resit untuk urusan pertukaran.',
            ),
            suggestedPhrase: tr(
              language,
              '“非常抱歉让您在回家后遇到这样的问题，谢谢您拿过来。如果您带了小票，我可以马上帮您检查换一件全新的；或者如果您更想退款，我请店长过来为您办理可以吗？”',
              '"I am sorry you had trouble with this item when you got home. If you have your receipt, I can check an exchange right away, or I can invite my supervisor over if you prefer a refund."',
              '"Maaf kerana produk ini bermasalah apabila anda pulang. Jika ada resit, saya boleh uruskan pertukaran sekarang, atau panggil penyelia untuk bayaran balik."',
            ),
            nextSteps: [
              tr(language, '检查换出的新品外观或包装是否完好', 'Inspect the replacement item together before handing it over', 'Periksa keadaan barangan gantian bersama pelanggan'),
              tr(language, '将有瑕疵的商品放入待检退货箱并做标记', 'Place the faulty item in the damaged/return bin with a quick note', 'Asingkan produk rosak ke kotak pemulangan beserta nota ringkas'),
            ],
          },
        },
        {
          id: 'opt_b',
          label: tr(
            language,
            '如果对方语气很激动或你不确定能否退换，礼貌告知“我请我们的值班经理来帮您处理，请稍等 1 分钟”',
            'If the customer gets loud or policy is unclear, stay polite and call your store supervisor over immediately',
            'Jika pelanggan meninggi suara atau polisi kurang pasti, kekal sopan dan panggil penyelia kedai dengan segera',
          ),
          feedback: {
            validationNote: tr(
              language,
              '在遇到激烈情绪或超出权限时请主管接手，是保护自己也保护服务质量的正确边界。',
              'Knowing when to involve a supervisor protects both your calm and store policy—completely valid and encouraged.',
              'Memanggil penyelia apabila berdepan tekanan atau isu luar bidang kuasa ialah langkah perlindungan diri yang betul.',
            ),
            practicalEffects: tr(
              language,
              '由有审批权限的店长接手，问题能更快按最高标准解决。',
              'The supervisor steps in with full approval authority to resolve the issue.',
              'Penyelia mempunyai kuasa penuh untuk menyelesaikan isu dengan cepat.',
            ),
            suggestedPhrase: tr(
              language,
              '“谢谢您告诉我，我希望为您妥善解决这个问题，我现在请值班主管过来直接协助您，请稍等 1 分钟。”',
              '"Thank you for letting us know. Let me bring my shift supervisor over right now so they can help solve this for you properly."',
              '"Terima kasih kerana memaklumkan. Izinkan saya panggil penyelia syif sekarang supaya beliau dapat bantu selesaikan perkara ini."',
            ),
            nextSteps: [
              tr(language, '简短客观地向店长说明顾客反馈了什么问题', 'Give your supervisor a calm 1-sentence summary of the issue', 'Beri ringkasan 1 ayat yang tenang kepada penyelia'),
            ],
          },
        },
      ],
    },
    {
      id: 'sim_sales_out_of_stock',
      title: tr(
        language,
        '情景 2：顾客想买的尺码或商品在货架上正好卖完了',
        'Scenario 2: A shopper asks for an item or size that is out of stock on the shelf',
        'Situasi 2: Pelanggan mencari saiz atau produk yang habis di rak',
      ),
      situation: tr(
        language,
        '一位顾客指着空货架问你：“这款鞋还有 42 码（或 M 码）吗？”货架上看不到。你会怎么做？',
        'A customer points to an empty spot on the shelf and asks: "Do you still have this in Medium?" You cannot see any on display.',
        'Pelanggan menunjuk ke rak yang kosong dan bertanya: "Ada lagi saiz M untuk barang ini?" Tiada stok kelihatan di rak.',
      ),
      options: [
        {
          id: 'opt_a',
          label: tr(
            language,
            '礼貌说“我帮您去系统/仓库查一下，请稍等 2 分钟”，查完后给对方准确答复或相似替代款建议',
            'Tell the shopper politely "Let me check our stockroom/system for you—back in 2 minutes," then share exact results',
            'Maklumkan dengan sopan "Saya semak di sistem/stor sebentar—dalam 2 minit", kemudian beri jawapan tepat',
          ),
          feedback: {
            validationNote: tr(
              language,
              '给顾客明确的等待时间（2分钟）再去查库存，是非常体贴又专业的零售习惯。',
              'Giving a clear wait time while checking inventory builds trust and keeps communication clear.',
              'Memberi jangkaan masa semakan yang jelas membina kepercayaan pelanggan.',
            ),
            practicalEffects: tr(
              language,
              '如果有库存客人会非常开心；如果没有，你也能主动问要不要帮他看相似款式或邻近门店。',
              'If it is in the backroom, you make the sale; if sold out, you can show a similar item calmly.',
              'Jika ada di stor, jualan berjaya; jika habis, anda boleh cadangkan pilihan seakan sama.',
            ),
            suggestedPhrase: tr(
              language,
              '“请稍等我 2 分钟，我帮您在仓库和库存系统里核对一下，如果有我马上拿出来给您！”',
              '"Give me just 2 minutes to check our stockroom and system—I will be right back to let you know!"',
              '"Tunggu sebentar dalam 2 minit ya, saya periksa di stor dan sistem dahulu dan kembali segera!"',
            ),
            nextSteps: [
              tr(language, '如果真的卖光了，同时告诉库房同事补货或更新缺货标签', 'If out of stock, note it for your team restock list', 'Jika betul-betul habis, catat dalam senarai tambah stok pasukan'),
            ],
          },
        },
      ],
    },
    {
      id: 'sim_sales_pos_freeze',
      title: tr(
        language,
        '情景 3：收银台扫码枪或收银电脑突然卡住，后面还有顾客在等',
        'Scenario 3: Checkout scanner freezes while customers are waiting',
        'Situasi 3: Pengimbas kaunter bayaran tiba-tiba tersangkut ketika pelanggan menunggu',
      ),
      situation: tr(
        language,
        '你在收银台帮客人结账时，扫码系统突然无响应。后面还有两三位拿着商品等待结账的顾客。你会怎么做？',
        'While checking out a shopper, the POS terminal freezes completely. Two more customers are waiting behind them.',
        'Semasa mengimbas barangan pelanggan, sistem POS tiba-tiba terhenti. Dua lagi pelanggan sedang beratur di belakang.',
      ),
      options: [
        {
          id: 'opt_a',
          label: tr(
            language,
            '礼貌安抚顾客“系统正刷新需稍等 1 分钟”，同时请值班主管或隔壁收银同事过来协助分流或重启',
            'Calmly let the customer know the register froze, and call your supervisor or another cashier to assist/open another lane',
            'Maklumkan pelanggan dengan tenang bahawa mesin terhenti, dan panggil penyelia atau juruwang lain untuk membuka laluan kedua',
          ),
          feedback: {
            validationNote: tr(
              language,
              '设备卡住不是你的错。先用 1 句话告诉顾客“正在请同事帮忙处理”，能立刻降低现场的焦虑感。',
              'Equipment glitches are not your fault. Telling customers clearly that help is on the way keeps the queue calm.',
              'Gangguan mesin bukan salah anda. Memaklumkan bantuan sedang tiba menenangkan pelanggan yang menunggu.',
            ),
            practicalEffects: tr(
              language,
              '领班能帮你引导顾客到另一台收银机结账，问题很快解决。',
              'Your supervisor redirects shoppers to another register or restarts the terminal safely.',
              'Penyelia boleh membuka kaunter kedua atau memulakan semula mesin dengan selamat.',
            ),
            suggestedPhrase: tr(
              language,
              '“各位不好意思，这台收银机刚刚卡住了，我已经叫同事帮忙开旁边那台或者过来重启一下，请稍等！”',
              '"Sorry everyone, this register just froze—I am calling my lead right now to open the next counter for you!"',
              '"Maaf semua, kaunter ini terhenti sebentar—saya panggil penyelia sekarang untuk bantu atau buka kaunter sebelah!"',
            ),
            nextSteps: [
              tr(language, '未经指导不要强行拔电源线，等主管确认后重启', 'Do not pull power plugs without checking with your supervisor first', 'Elakkan mencabut palam kuasa tanpa arahan penyelia'),
            ],
          },
        },
      ],
    },
  ];
}

function getCustomOrGeneralSimScenarios(
  ctx: ResolvedWorkplaceJobContext,
  language: Language,
): LocalizedSimScenarioItem[] {
  const roleName = ctx.jobTitle;
  const duty = ctx.responsibilities[0] || tr(language, `${roleName}日常任务`, `${roleName} daily tasks`, `tugas harian ${roleName}`);
  const toolOrSkill = ctx.tools[0] || ctx.technicalSkills[0] || tr(language, '日常流程', 'the standard workflow', 'aliran kerja biasa');

  return [
    {
      id: 'sim_custom_priority',
      title: tr(
        language,
        `情景 1：主管同时安排了两项「${roleName}」工作`,
        `Scenario 1: Supervisor gives two ${roleName} tasks at once`,
        `Situasi 1: Penyelia memberi dua tugasan ${roleName} serentak`,
      ),
      situation: tr(
        language,
        `你的主管刚安排你完成「${duty}」，10 分钟后又让你立刻去处理另一件急事。同时面对两项要求让你觉得难以同时兼顾。你会怎么做？`,
        `Your supervisor asks you to handle "${duty}" and 10 minutes later asks for another urgent ${roleName} task due today. Trying to rush both at once feels overwhelming. What would you do?`,
        `Penyelia meminta anda mengendalikan "${duty}" dan 10 minit kemudian menambah satu lagi tugasan ${roleName} yang segera hari ini. Apakah yang anda akan lakukan?`,
      ),
      options: [
        {
          id: 'opt_a',
          label: tr(
            language,
            '把两件事记在纸上或清单里，礼貌问主管“请问哪一件最先需要？”然后专心先做完第一件',
            'Write both tasks down, politely ask your supervisor which is #1 priority, and work one step at a time',
            'Catat kedua-duanya, tanya penyelia mana keutamaan #1, dan siapkan satu demi satu',
          ),
          feedback: {
            validationNote: tr(
              language,
              '非常有效率又减少压力的办法！确认清楚谁排第一，比同时抓两件事更容易把事情一次做对。',
              'Calm and effective! Confirming priority #1 removes guesswork and lets you do accurate work without overload.',
              'Sangat tenang dan berkesan! Mengesahkan keutamaan #1 membantu anda fokus tanpa beban melampau.',
            ),
            practicalEffects: tr(
              language,
              '主管会帮你排出先后顺序，你可以安安心心先做好一件。',
              'Your supervisor gives a clear order so you finish the urgent piece cleanly first.',
              'Penyelia memberi urutan jelas supaya tugas utama siap dengan kemas.',
            ),
            suggestedPhrase: tr(
              language,
              `“Hi [主管名字]，我现在手上有「${duty}」和刚安排的这项急事。为了按要求准时完成，请问我今天先优先做哪一件？”`,
              `"Hi [Supervisor], I have both ${duty} and this new urgent task on my list. Which one should I prioritize first today?"`,
              `"Hai [Penyelia], saya ada ${duty} dan tugasan segera baharu ini. Yang manakah patut saya utamakan dahulu hari ini?"`,
            ),
            nextSteps: [
              tr(language, '在「每日职场清单」上把排在后面的任务标出来', 'Add both tasks to your checklist so nothing is forgotten', 'Catat kedua-duanya dalam senarai semak supaya tiada yang tertinggal'),
            ],
          },
        },
        {
          id: 'opt_b',
          label: tr(
            language,
            '什么都不问，自己加速来回切换同时做两件事',
            'Say nothing and rush both tasks back and forth',
            'Berdiam diri dan menyiapkan kedua-duanya secara tergesa-gesa',
          ),
          feedback: {
            validationNote: tr(
              language,
              '想努力把主管交代的事全部做完的心态很可贵，不过同时赶两件急事容易出错，主管通常更欢迎你先问清楚。',
              'Wanting to finish everything quickly is understandable, though supervisors almost always prefer a quick priority check over rushed mistakes.',
              'Niat menyiapkan semua kerja dengan cepat memang baik, namun penyelia lebih menghargai semakan keutamaan berbanding kesilapan tergesa-gesa.',
            ),
            practicalEffects: tr(
              language,
              '如果猜错了优先级，可能会把不急的那件先做完而耽误了最急的。',
              'Guessing which is urgent risks delaying the one your supervisor needed first.',
              'Meneka keutamaan berisiko melambatkan tugasan yang paling diperlukan.',
            ),
            suggestedPhrase: tr(
              language,
              '可以简单发一句：“请问这两件事哪一件今天必须先交？”',
              'Try asking simply: "Which of these two needs to be finished first today?"',
              'Cuba tanya secara ringkas: "Antara dua ini, yang manakah mesti siap dahulu hari ini?"',
            ),
            nextSteps: [
              tr(language, '记住：确认顺序是负责任的表现', 'Remember: confirming priority is a professional habit', 'Ingat: mengesahkan keutamaan ialah amalan kerja yang baik'),
            ],
          },
        },
      ],
    },
    {
      id: 'sim_custom_unfamiliar',
      title: tr(
        language,
        `情景 2：被要求使用或处理还不熟悉的「${toolOrSkill}」`,
        `Scenario 2: Asked to handle an unfamiliar ${roleName} duty (${toolOrSkill})`,
        `Situasi 2: Diminta mengendalikan tugas ${roleName} yang belum biasa (${toolOrSkill})`,
      ),
      situation: tr(
        language,
        `同事或主管请你今天帮忙完成涉及「${toolOrSkill}」的工作，但这是你入职后第一次单独操作，不确定具体步骤。你会怎么做？`,
        `A colleague asks you to handle a task using ${toolOrSkill} for ${roleName}, and this is your first time doing it on your own. What would you do?`,
        `Rakan atau penyelia meminta anda mengendalikan tugas melibatkan ${toolOrSkill} untuk ${roleName} buat pertama kali bersendirian. Apakah tindakan anda?`,
      ),
      options: [
        {
          id: 'opt_a',
          label: tr(
            language,
            '先看一眼现有的工作指引或笔记，再礼貌请同事确认第一步应该怎么做或有没有示范例子',
            'Review any available work guide briefly, then politely ask a colleague to confirm step 1 or share an example',
            'Semak panduan kerja sedia ada sebentar, kemudian tanya rakan secara sopan untuk mengesahkan langkah 1 atau contoh',
          ),
          feedback: {
            validationNote: tr(
              language,
              '先自己查一下资料再针对性提问，是非常稳重且受团队欢迎的做法！',
              'Checking notes first and then asking one specific question shows great initiative and avoids errors.',
              'Menyemak nota dahulu sebelum bertanya soalan khusus menunjukkan inisiatif yang sangat baik.',
            ),
            practicalEffects: tr(
              language,
              '同事能很快给你参考步骤，你按步骤做就很有把握。',
              'Your colleague shares a quick example so you can follow each step clearly.',
              'Rakan anda berkongsi contoh jelas untuk anda ikuti langkah demi langkah.',
            ),
            suggestedPhrase: tr(
              language,
              `“Hi [同事]，这是我第一次负责「${toolOrSkill}」，我看过笔记了，但想确认第一步是不是这样操作，有空帮我看一下吗？”`,
              `"Hi [Name], first time doing ${toolOrSkill} on my own—I checked the notes and just want to confirm Step 1. Could you share a quick example?"`,
              `"Hai [Nama], ini kali pertama saya buat ${toolOrSkill} sendiri—saya sudah semak nota dan cuma mahu sahkan Langkah 1. Boleh kongsi contoh ringkas?"`,
            ),
            nextSteps: [
              tr(language, '把同事教的关键步骤记在自己的笔记本里', 'Write the confirmed steps down for next time', 'Catatkan langkah yang disahkan untuk rujukan akan datang'),
            ],
          },
        },
      ],
    },
    {
      id: 'sim_custom_concern',
      title: tr(
        language,
        `情景 3：遇到他人对「${roleName}」工作结果表示不满或提出问题`,
        `Scenario 3: Someone is unhappy or confused about a ${roleName} task`,
        `Situasi 3: Seseorang tidak berpuas hati atau keliru tentang hasil kerja ${roleName}`,
      ),
      situation: tr(
        language,
        `一位顾客或同事对「${duty}」的结果不太满意，直接过来问你：“这里好像跟我想的不太一样，怎么回事？”你会怎么应对？`,
        `A customer or coworker looks frustrated and says there is a problem or mix-up with ${duty}. You want to handle it calmly. What would you do?`,
        `Seorang pelanggan atau rakan sekerja kelihatan kecewa dan memaklumkan terdapat masalah pada ${duty}. Bagaimanakah anda menanganinya dengan tenang?`,
      ),
      options: [
        {
          id: 'opt_a',
          label: tr(
            language,
            '先冷静倾听并礼貌致歉，说清楚你现在可以怎么帮忙核对或请主管协助处理',
            'Listen calmly, apologize for the confusion, and explain one concrete next step (checking details or calling your supervisor)',
            'Dengar dengan tenang, mohon maaf atas kekeliruan, dan nyatakan satu langkah jelas (semak semula atau rujuk penyelia)',
          ),
          feedback: {
            validationNote: tr(
              language,
              '情绪平稳、先听完问题再给具体动作，是化解误会最快的方式。',
              'Staying calm, listening first, and giving one clear follow-up step turns tense moments into smooth problem-solving.',
              'Kekal tenang, mendengar dahulu, dan memberi langkah tindakan jelas membantu menyelesaikan isu dengan baik.',
            ),
            practicalEffects: tr(
              language,
              '对方看到你在认真核实，态度通常会立刻缓和。',
              'The other person sees you are taking real action to help.',
              'Pihak tersebut melihat anda serius mengambil tindakan membantu.',
            ),
            suggestedPhrase: tr(
              language,
              '“抱歉让您遇到困扰，谢谢您告诉我。我现在先帮您核对一下具体情况（或请我的主管过来协助），大概几分钟给您答复。”',
              '"I am sorry about the confusion, and thank you for letting me know. Let me check the details right now (or invite my supervisor to help) and get back to you promptly."',
              '"Maaf atas kekeliruan ini, dan terima kasih kerana memaklumkan. Izinkan saya semak butiran sekarang (atau panggil penyelia untuk membantu)."',
            ),
            nextSteps: [
              tr(language, '把核对结果或改好的细节再跟对方确认一次', 'Double-check the updated result before finishing', 'Semak semula hasil yang diperbetulkan sebelum selesai'),
            ],
          },
        },
      ],
    },
    {
      id: 'sim_custom_unclear',
      title: tr(
        language,
        '情景 4：同事发来的文字或口头指令比较含糊',
        'Scenario 4: An instruction feels vague or missing key details',
        'Situasi 4: Arahan yang diterima terasa kabur atau kekurangan butiran',
      ),
      situation: tr(
        language,
        `你收到一条关于「${duty}」的简短消息：“帮我顺便处理一下这个，今天搞定。”但没有说明具体做到什么标准、或者文件/物品在哪里。`,
        `You receive a brief message about ${duty}: "Please handle this whenever you can today." It does not say where the materials are or what exact result is expected.`,
        `Anda menerima mesej ringkas mengenai ${duty}: "Tolong uruskan ini hari ini." Tiada maklumat tentang lokasi bahan atau hasil tepat yang dikehendaki.`,
      ),
      options: [
        {
          id: 'opt_a',
          label: tr(
            language,
            '礼貌发送 2 个具体问题：1) 物品/文件在哪里？2) 希望今天几点前完成到什么程度？',
            'Send 2 short written questions: 1) Where should I find/check the materials? 2) What time is it needed?',
            'Hantar 2 soalan bertulis ringkas: 1) Di mana bahan atau rekodnya? 2) Pukul berapa ia diperlukan?',
          ),
          feedback: {
            validationNote: tr(
              language,
              '非常清晰无歧义的书面提问！用 1、2 编号让对方只需要花 10 秒就能回复完整。',
              'Clear, low-ambiguity written communication! Numbering 1 and 2 makes it effortless for them to reply accurately.',
              'Komunikasi bertulis yang sangat jelas! Penomboran 1 dan 2 memudahkan mereka membalas dengan tepat.',
            ),
            practicalEffects: tr(
              language,
              '你很快能拿到明确地点与要求，一次把工作做对。',
              'You get the exact location and expectations right away with zero guessing.',
              'Anda terus mendapat lokasi dan jangkaan tepat tanpa perlu meneka.',
            ),
            suggestedPhrase: tr(
              language,
              `“收到！为了做好「${duty}」，我想确认两个小细节：1) 相关物品/资料放在哪里？2) 希望几点前给您？”`,
              `"Got it! Just two quick questions for ${duty}: 1) Where are the materials located? 2) What time would you like it ready?"`,
              `"Baik! Dua soalan ringkas untuk ${duty}: 1) Di manakah bahan atau dokumen disimpan? 2) Pukul berapa perlu siap?"`,
            ),
            nextSteps: [
              tr(language, '确认好后一步一步开始执行', 'Start with step 1 calmly once confirmed', 'Mulakan langkah 1 dengan tenang selepas disahkan'),
            ],
          },
        },
      ],
    },
  ];
}

export function getBaselineSimScenarios(
  ctx: ResolvedWorkplaceJobContext,
  language: Language,
): LocalizedSimScenarioItem[] {
  if (ctx.industryId === 'food_beverage') {
    return getFoodBeverageSimScenarios(language);
  }
  if (ctx.industryId === 'administration') {
    return getAdminSimScenarios(language);
  }
  if (ctx.industryId === 'retail') {
    return getRetailSimScenarios(language);
  }
  if (ctx.industryId === 'it') {
    const devDeadlineScenario: LocalizedSimScenarioItem = {
      id: 'sim_it_serious_bug',
      title: tr(
        language,
        '情景 1：临近项目截止日期时突然发现一个严重 Bug',
        'Scenario 1: You discover a serious bug shortly before a project deadline',
        'Situasi 1: Anda menemui pepijat serius sejurus sebelum tarikh akhir projek',
      ),
      situation: tr(
        language,
        '明天上午就要交付版本，你在今天下午最后一次测试时发现一个严重 Bug：提交表单有时会丢失数据。你不确定 2 小时内能否修好。你会怎么做？',
        'You discover a serious bug shortly before a project deadline: the submit form can lose data under certain steps, and it is due tomorrow morning. What would you do?',
        'Anda menemui pepijat serius sejurus sebelum tarikh akhir projek: borang penghantaran boleh kehilangan data dalam keadaan tertentu dan perlu diserahkan esok pagi. Apakah yang anda akan lakukan?',
      ),
      options: [
        {
          id: 'opt_a',
          label: tr(
            language,
            '立刻记录复现步骤和截图，冷静发消息同步主管和团队影响范围，并说明你初步排查预计需要多久',
            'Document the exact repro steps and error details, alert your lead right away with impact, and share a realistic fix check time',
            'Rekodkan langkah ulangan dan tangkapan skrin, maklumkan ketua pasukan segera tentang kesannya serta anggaran masa semakan',
          ),
          feedback: {
            validationNote: tr(
              language,
              '非常成熟专业的工程沟通！尽早透明地带着复现证据上报问题，比隐瞒或硬扛更能保护上线质量。',
              'Mature engineering habit! Flagging a serious bug early with clear repro steps protects the release and builds team trust.',
              'Amalan kejuruteraan yang sangat matang! Melaporkan pepijat awal bersama bukti langkah ulangan melindungi kualiti projek.',
            ),
            practicalEffects: tr(
              language,
              '技术主管能立刻帮你安排老同事一起排查，或者决定先回滚/延后发布。',
              'Your lead can either pair someone with you to fix it fast or adjust the release plan safely.',
              'Ketua pasukan boleh mengatur rakan membantu atau melaraskan jadual pelancaran dengan selamat.',
            ),
            suggestedPhrase: tr(
              language,
              '“Hi [主管]，我在提交前测试发现一个严重问题：按 [步骤] 操作会导致数据未保存（见截图/日志）。我现在正定位原因，预计 30 分钟内同步您是否能在今天修好。”',
              '"Hi [Lead], flagging a serious bug before release: following [Steps] causes data loss (logs/screenshot attached). I am investigating now and will update you in 30 minutes on a fix ETA."',
              '"Hai [Ketua], memaklumkan pepijat serius sebelum pelancaran: mengikut [Langkah] menyebabkan data hilang (log/gambar dilampirkan). Saya sedang menyemak puncanya dan akan kemas kini dalam 30 minit."',
            ),
            nextSteps: [
              tr(language, '先保存报错日志与最小复现步骤', 'Save the error log and minimal repro steps', 'Simpan log ralat dan langkah ulangan ringkas'),
              tr(language, '把消息发给主管后再安心集中精力排查', 'Send the update first so you can debug calmly', 'Hantar makluman dahulu supaya dapat menyemak kod dengan tenang'),
            ],
          },
        },
        {
          id: 'opt_b',
          label: tr(
            language,
            '不告诉任何人，熬夜自己一个人强行改代码到深夜看看能不能碰运气修好',
            'Stay silent and try to fix it alone without warning the team',
            'Berdiam diri dan cuba membaikinya seorang diri tanpa memberitahu pasukan',
          ),
          feedback: {
            validationNote: tr(
              language,
              '想自己扛下来不拖累大家的心情可以理解，但临近截止期的高风险 Bug 一定要提前告知团队。',
              'Wanting to fix it yourself is understandable, though hiding a late blocker puts the whole release at risk.',
              'Niat menyelesaikannya sendiri difahami, namun merahsiakan halangan saat akhir boleh menjejaskan seluruh pelancaran.',
            ),
            practicalEffects: tr(
              language,
              '万一到截止时间还没修好，团队会措手不及；提前 1 分钟同步反而能得到帮助。',
              'If it takes longer than expected, the team has no time to prepare a backup plan.',
              'Jika mengambil masa lebih lama, pasukan tiada masa menyediakan pelan sandaran.',
            ),
            suggestedPhrase: tr(
              language,
              '早预警安全句：“发现一个发布阻断问题（附截图），我先查 30 分钟，同时也同步给您提前知晓。”',
              'Safe early alert: "Flagging a potential release blocker (details attached). Investigating for 30 mins and keeping you posted."',
              'Makluman awal: "Menemui isu penghalang pelancaran (butiran dilampirkan). Saya semak 30 minit dan akan maklumkan perkembangan."',
            ),
            nextSteps: [
              tr(language, '记住：发现严重 Bug 并及时报备是加分项不是过错', 'Reporting serious bugs early is a strength in software teams', 'Melaporkan pepijat serius lebih awal ialah kekuatan dalam pasukan perisian'),
            ],
          },
        },
      ],
    };

    const existingItScenarios: LocalizedSimScenarioItem[] = WORKPLACE_SIM_SCENARIOS.slice(0, 4).map((sc) => ({
      id: sc.id,
      title: sc.title[language],
      situation: sc.situation[language],
      options: sc.options.map((opt) => ({
        id: opt.id,
        label: opt.label[language],
        feedback: opt.feedback[language],
      })),
    }));

    return [devDeadlineScenario, ...existingItScenarios];
  }

  return getCustomOrGeneralSimScenarios(ctx, language);
}
