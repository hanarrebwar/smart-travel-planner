// Server-side texts for emails, notifications and AI suggestions in the three
// supported languages: English (en), Arabic (ar) and Sorani Kurdish (ckb).

const LANGS = ['en', 'ar', 'ckb'];

let currentLang = 'en';
function iqd(n) {
  return `${Math.round(Number(n) || 0).toLocaleString('en-US')} ${currentLang === 'en' ? 'IQD' : 'د.ع'}`;
}

const T = {
  en: {
    category: { accommodation: 'accommodation', transport: 'transport', food: 'food', entertainment: 'entertainment', other: 'other' },
    // ---- AI rules from SRS UC015 ----
    rule_over80: p => `You have used ${p.pct}% of your budget (${iqd(p.spent)} of ${iqd(p.budget)}). Consider reducing remaining expenses; your biggest category is ${p.topCat} (${iqd(p.topAmt)}).`,
    rule_gap: p => `There is a ${p.hours}-hour gap on Day ${p.day} between "${p.a}" and "${p.b}". Consider adding an activity or reducing travel time.`,
    rule_remaining: p => `You have budget remaining (${iqd(p.remaining)}, ${p.pct}% of your budget). Consider adding more activities to your itinerary${p.idea ? `, for example ${p.idea}` : ''}.`,
    // ---- Additional dataset rules (FYP2) ----
    rule_cheaper_month: p => `Flights are usually cheaper in ${p.month}: about ${iqd(p.cheap)} return instead of ${iqd(p.current)} for your dates (you could save ${iqd(p.save)}).`,
    rule_plan_over_budget: p => `The estimated total cost of this trip is ${iqd(p.estimate)}, which is ${iqd(p.diff)} more than your budget. Choosing public transport and budget hotels could bring it down to about ${iqd(p.cheapEstimate)}.`,
    rule_route: p => `On Day ${p.day} your activities zig-zag across the city. Visiting them in this order saves about ${p.km} km: ${p.order}.`,
    rule_taxi: p => `${p.pct}% of your spending so far is on transport. In ${p.city} a bus or metro ride costs about ${iqd(p.ride)} compared with about ${iqd(p.taxi)} for a typical 5 km taxi ride.`,
    no_recommendations: 'No recommendations at this time. Keep planning your trip!',
    // ---- Notifications / emails ----
    budget_alert: p => `Budget alert for your trip to ${p.destination}: you have spent ${iqd(p.spent)} of your ${iqd(p.budget)} budget (${p.pct}%), which reached your ${p.threshold}% alert level.`,
    budget_alert_ai: p => `Smart advice: your biggest spending is on ${p.topCat} (${iqd(p.topAmt)}). ${p.daysLeft > 0 ? (p.remaining > 0 ? `To stay within budget for the remaining ${p.daysLeft} day(s), try to spend no more than ${iqd(p.perDay)} per day.` : `You are already over budget with ${p.daysLeft} day(s) left; try free activities and public transport.`) : ''} ${p.tip || ''}`.trim(),
    trip_reminder: p => `Reminder: your trip to ${p.destination} starts on ${p.date} (${p.days === 0 ? 'today' : `in ${p.days} day(s)`}). Your budget is ${iqd(p.budget)}.`,
    activity_reminder: p => `Upcoming activity: "${p.activity}" on Day ${p.day} of your trip to ${p.destination} starts at ${p.time}${p.location ? ` (${p.location})` : ''}.`,
    email_subject_budget: p => `Budget alert: ${p.destination}`,
    email_subject_trip: p => `Trip reminder: ${p.destination}`,
    email_subject_activity: p => `Activity reminder: ${p.activity}`,
    email_subject_reset: 'Reset your password',
    email_reset: p => `We received a request to reset your password. Open this link within 1 hour to choose a new password: ${p.link}\nIf you did not ask for this, you can ignore this email.`,
    email_footer: 'Smart Travel Planning and Expense Optimization System',
    tip_public_transport: 'Tip: using the bus or metro instead of taxis usually saves the most money.',
    tip_free: p => `Tip: free places to visit in ${p.city} include ${p.places}.`
  },
  ar: {
    category: { accommodation: 'الإقامة', transport: 'النقل', food: 'الطعام', entertainment: 'الترفيه', other: 'أخرى' },
    rule_over80: p => `لقد استخدمت ${p.pct}% من ميزانيتك (${iqd(p.spent)} من ${iqd(p.budget)}). فكّر في تقليل المصاريف المتبقية؛ أكبر فئة إنفاق لديك هي ${p.topCat} (${iqd(p.topAmt)}).`,
    rule_gap: p => `توجد فجوة مدتها ${p.hours} ساعات في اليوم ${p.day} بين "${p.a}" و"${p.b}". فكّر في إضافة نشاط أو تقليل وقت التنقل.`,
    rule_remaining: p => `لديك ميزانية متبقية (${iqd(p.remaining)}، أي ${p.pct}% من ميزانيتك). فكّر في إضافة المزيد من الأنشطة إلى برنامج رحلتك${p.idea ? `، مثل ${p.idea}` : ''}.`,
    rule_cheaper_month: p => `تكون الرحلات الجوية عادةً أرخص في شهر ${p.month}: حوالي ${iqd(p.cheap)} ذهاباً وإياباً بدلاً من ${iqd(p.current)} لتواريخك (يمكنك توفير ${iqd(p.save)}).`,
    rule_plan_over_budget: p => `التكلفة التقديرية الإجمالية لهذه الرحلة هي ${iqd(p.estimate)}، أي أكثر من ميزانيتك بمقدار ${iqd(p.diff)}. اختيار النقل العام والفنادق الاقتصادية قد يخفضها إلى حوالي ${iqd(p.cheapEstimate)}.`,
    rule_route: p => `في اليوم ${p.day} تتنقل أنشطتك ذهاباً وإياباً عبر المدينة. زيارتها بهذا الترتيب توفّر حوالي ${p.km} كم: ${p.order}.`,
    rule_taxi: p => `${p.pct}% من إنفاقك حتى الآن على النقل. في ${p.city} تكلف رحلة الحافلة أو المترو حوالي ${iqd(p.ride)} مقارنة بحوالي ${iqd(p.taxi)} لرحلة تاكسي عادية مسافتها 5 كم.`,
    no_recommendations: 'لا توجد توصيات في الوقت الحالي. استمر في تخطيط رحلتك!',
    budget_alert: p => `تنبيه الميزانية لرحلتك إلى ${p.destination}: لقد أنفقت ${iqd(p.spent)} من ميزانيتك البالغة ${iqd(p.budget)} (${p.pct}%)، وقد وصلت إلى حد التنبيه ${p.threshold}%.`,
    budget_alert_ai: p => `نصيحة ذكية: أكبر إنفاق لديك على ${p.topCat} (${iqd(p.topAmt)}). ${p.daysLeft > 0 ? (p.remaining > 0 ? `للبقاء ضمن الميزانية خلال الأيام المتبقية (${p.daysLeft})، حاول ألا تنفق أكثر من ${iqd(p.perDay)} في اليوم.` : `لقد تجاوزت الميزانية وما زال أمامك ${p.daysLeft} يوم؛ جرّب الأنشطة المجانية والنقل العام.`) : ''} ${p.tip || ''}`.trim(),
    trip_reminder: p => `تذكير: تبدأ رحلتك إلى ${p.destination} في ${p.date} (${p.days === 0 ? 'اليوم' : `بعد ${p.days} يوم`}). ميزانيتك ${iqd(p.budget)}.`,
    activity_reminder: p => `نشاط قادم: "${p.activity}" في اليوم ${p.day} من رحلتك إلى ${p.destination} يبدأ الساعة ${p.time}${p.location ? ` (${p.location})` : ''}.`,
    email_subject_budget: p => `تنبيه الميزانية: ${p.destination}`,
    email_subject_trip: p => `تذكير بالرحلة: ${p.destination}`,
    email_subject_activity: p => `تذكير بالنشاط: ${p.activity}`,
    email_subject_reset: 'إعادة تعيين كلمة المرور',
    email_reset: p => `تلقينا طلباً لإعادة تعيين كلمة المرور الخاصة بك. افتح هذا الرابط خلال ساعة واحدة لاختيار كلمة مرور جديدة: ${p.link}\nإذا لم تطلب ذلك، يمكنك تجاهل هذه الرسالة.`,
    email_footer: 'نظام تخطيط السفر الذكي وتحسين النفقات',
    tip_public_transport: 'نصيحة: استخدام الحافلة أو المترو بدلاً من سيارات الأجرة يوفّر أكبر قدر من المال عادةً.',
    tip_free: p => `نصيحة: من الأماكن المجانية للزيارة في ${p.city}: ${p.places}.`
  },
  ckb: {
    category: { accommodation: 'نیشتەجێبوون', transport: 'گواستنەوە', food: 'خواردن', entertainment: 'کات بەسەربردن', other: 'هیتر' },
    rule_over80: p => `تۆ ${p.pct}%ی بودجەکەت بەکارهێناوە (${iqd(p.spent)} لە ${iqd(p.budget)}). بیر لە کەمکردنەوەی خەرجییەکانی داهاتوو بکەرەوە؛ گەورەترین جۆری خەرجیت ${p.topCat}ە (${iqd(p.topAmt)}).`,
    rule_gap: p => `لە ڕۆژی ${p.day} بۆشاییەکی ${p.hours} کاتژمێری هەیە لە نێوان "${p.a}" و "${p.b}". بیر لە زیادکردنی چالاکییەک یان کەمکردنەوەی کاتی هاتوچۆ بکەرەوە.`,
    rule_remaining: p => `هێشتا بودجەت ماوە (${iqd(p.remaining)}، واتە ${p.pct}%ی بودجەکەت). بیر لە زیادکردنی چالاکی زیاتر بۆ بەرنامەی گەشتەکەت بکەرەوە${p.idea ? `، بۆ نموونە ${p.idea}` : ''}.`,
    rule_cheaper_month: p => `گەشتی فڕۆکە بە زۆری لە مانگی ${p.month} هەرزانترە: نزیکەی ${iqd(p.cheap)} بۆ چوون و گەڕانەوە لە جیاتی ${iqd(p.current)} بۆ بەروارەکانی تۆ (دەتوانیت ${iqd(p.save)} پاشەکەوت بکەیت).`,
    rule_plan_over_budget: p => `تێچووی خەمڵێنراوی گشتی ئەم گەشتە ${iqd(p.estimate)}ە، کە ${iqd(p.diff)} زیاترە لە بودجەکەت. هەڵبژاردنی گواستنەوەی گشتی و هوتێلی هەرزان دەتوانێت بیگەیەنێتە نزیکەی ${iqd(p.cheapEstimate)}.`,
    rule_route: p => `لە ڕۆژی ${p.day} چالاکییەکانت بە شێوەیەکی پچڕپچڕ بە شاردا بڵاون. سەردانیکردنیان بەم ڕیزبەندییە نزیکەی ${p.km} کم کەم دەکاتەوە: ${p.order}.`,
    rule_taxi: p => `${p.pct}%ی خەرجییەکانت تا ئێستا بۆ گواستنەوە بووە. لە ${p.city} سواربوونی پاس یان مەترۆ نزیکەی ${iqd(p.ride)} تێدەچێت، بەراورد بە نزیکەی ${iqd(p.taxi)} بۆ تەکسییەکی ئاسایی بۆ ٥ کم.`,
    no_recommendations: 'لە ئێستادا هیچ پێشنیارێک نییە. بەردەوام بە لە پلاندانانی گەشتەکەت!',
    budget_alert: p => `ئاگاداری بودجە بۆ گەشتەکەت بۆ ${p.destination}: تۆ ${iqd(p.spent)}ت خەرج کردووە لە بودجەی ${iqd(p.budget)} (${p.pct}%)، کە گەیشتووەتە ئاستی ئاگادارکردنەوەی ${p.threshold}%.`,
    budget_alert_ai: p => `ئامۆژگاری زیرەک: زۆرترین خەرجیت بۆ ${p.topCat}ە (${iqd(p.topAmt)}). ${p.daysLeft > 0 ? (p.remaining > 0 ? `بۆ ئەوەی لە ناو بودجەدا بمێنیتەوە بۆ ${p.daysLeft} ڕۆژی ماوە، هەوڵ بدە ڕۆژانە زیاتر لە ${iqd(p.perDay)} خەرج نەکەیت.` : `تۆ لە بودجە تێپەڕیویت و ${p.daysLeft} ڕۆژت ماوە؛ چالاکیی بێبەرامبەر و گواستنەوەی گشتی تاقی بکەرەوە.`) : ''} ${p.tip || ''}`.trim(),
    trip_reminder: p => `بیرخستنەوە: گەشتەکەت بۆ ${p.destination} لە ${p.date} دەست پێدەکات (${p.days === 0 ? 'ئەمڕۆ' : `دوای ${p.days} ڕۆژ`}). بودجەکەت ${iqd(p.budget)}ە.`,
    activity_reminder: p => `چالاکیی داهاتوو: "${p.activity}" لە ڕۆژی ${p.day}ی گەشتەکەت بۆ ${p.destination} لە کاتژمێر ${p.time} دەست پێدەکات${p.location ? ` (${p.location})` : ''}.`,
    email_subject_budget: p => `ئاگاداری بودجە: ${p.destination}`,
    email_subject_trip: p => `بیرخستنەوەی گەشت: ${p.destination}`,
    email_subject_activity: p => `بیرخستنەوەی چالاکی: ${p.activity}`,
    email_subject_reset: 'گۆڕینی وشەی نهێنی',
    email_reset: p => `داواکارییەکمان پێگەیشت بۆ گۆڕینی وشەی نهێنییەکەت. لە ماوەی یەک کاتژمێردا ئەم بەستەرە بکەرەوە بۆ دانانی وشەی نهێنی نوێ: ${p.link}\nئەگەر تۆ داوات نەکردووە، دەتوانیت ئەم ئیمەیڵە پشتگوێ بخەیت.`,
    email_footer: 'سیستەمی پلاندانانی زیرەکی گەشت و باشترکردنی خەرجی',
    tip_public_transport: 'ئامۆژگاری: بەکارهێنانی پاس یان مەترۆ لە جیاتی تەکسی بە زۆری زۆرترین پارە پاشەکەوت دەکات.',
    tip_free: p => `ئامۆژگاری: شوێنی بێبەرامبەر بۆ سەردان لە ${p.city}: ${p.places}.`
  }
};

const MONTHS = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  ar: ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'],
  ckb: ['کانوونی دووەم', 'شوبات', 'ئازار', 'نیسان', 'ئایار', 'حوزەیران', 'تەممووز', 'ئاب', 'ئەیلوول', 'تشرینی یەکەم', 'تشرینی دووەم', 'کانوونی یەکەم']
};

function lang(l) { return LANGS.includes(l) ? l : 'en'; }

function t(l, key, params = {}) {
  currentLang = lang(l);
  const dict = T[currentLang];
  const v = dict[key] ?? T.en[key];
  return typeof v === 'function' ? v(params) : v;
}

function cat(l, c) { return T[lang(l)].category[c] || c; }
function month(l, m) { return MONTHS[lang(l)][m]; }

module.exports = { t, cat, month, iqd, LANGS, lang };
