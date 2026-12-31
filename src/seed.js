'use strict';
/**
 * Demo content for Alpha Med.
 *   npm start        seeds automatically the first time (empty database)
 *   npm run seed     seeds only if the database is empty
 *   npm run reset    wipes everything and re-seeds
 * Replace this file's content with your real courses whenever you like — the
 * admin and teacher screens can also create everything from the UI.
 */
const { run, get, all, exec, tx } = require('./db');
const { hashPassword } = require('./auth');

const T = (o) => ({ title_en: '', title_ar: '', ...o });

function wipe() {
  exec(`
    PRAGMA foreign_keys = OFF;
    DELETE FROM progress; DELETE FROM quiz_attempts; DELETE FROM enrollments;
    DELETE FROM options; DELETE FROM questions; DELETE FROM quizzes;
    DELETE FROM lectures; DELETE FROM sections; DELETE FROM announcements;
    DELETE FROM teacher_invoices; DELETE FROM courses; DELETE FROM subjects;
    DELETE FROM sessions; DELETE FROM users; DELETE FROM settings;
    DELETE FROM sqlite_sequence;
    PRAGMA foreign_keys = ON;`);
}

function user(name, email, password, role, extra = {}) {
  return run(
    'INSERT INTO users (name, email, password_hash, role, headline_en, headline_ar, bio_en, bio_ar) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    name, email, hashPassword(password), role,
    extra.headline_en || '', extra.headline_ar || '', extra.bio_en || '', extra.bio_ar || '',
  ).id;
}

function seed({ force = false, quiet = true } = {}) {
  const log = (...a) => { if (!quiet) console.log(...a); };
  tx(() => {
    if (force) wipe();

    /* ── people ─────────────────────────────────────────────────────────── */
    const admin = user('Youssef Reda', 'admin@alphamed.app', 'admin1234', 'admin', {
      headline_en: 'Platform owner', headline_ar: 'صاحب المنصة',
    });
    const sabry = user('Dr. Ahmed Sabry', 'teacher@alphamed.app', 'teacher1234', 'teacher', {
      headline_en: 'Anatomy lecturer · Kasr Al Ainy', headline_ar: 'محاضر تشريح · قصر العيني',
      bio_en: 'Teaches upper limb and thorax anatomy to first- and second-year students, and runs the weekly dissection hall sessions.',
      bio_ar: 'بيدرّس تشريح الطرف العلوي والصدر لطلبة أولى وتانية، وبيقود حصص المشرحة الأسبوعية.',
    });
    const mona = user('Dr. Mona Kamel', 'mona@alphamed.app', 'teacher1234', 'teacher', {
      headline_en: 'Biochemistry lecturer', headline_ar: 'محاضرة كيمياء حيوية',
      bio_en: 'Focuses on metabolism and how it shows up in clinical cases, with a question bank for the final exam.',
      bio_ar: 'بتركّز على الميتابوليزم وعلاقته بالحالات السريرية، ومعاها بنك أسئلة للامتحان النهائي.',
    });
    const hany = user('Dr. Hany Fouad', 'hany@alphamed.app', 'teacher1234', 'teacher', {
      headline_en: 'Microbiology lecturer', headline_ar: 'محاضر ميكروبيولوجي',
      bio_en: 'Bacteriology and antibiotics, taught through the organisms students actually get asked about.',
      bio_ar: 'بكتيريا ومضادات حيوية، بالطريقة اللي بييجي بيها الأسئلة فعلاً.',
    });
    const student = user('Nour Abdelrahman', 'student@alphamed.app', 'student1234', 'student');
    const sara = user('Sara Ibrahim', 'sara@example.com', 'student1234', 'student');
    const omar = user('Omar Tarek', 'omar@example.com', 'student1234', 'student');
    const mariam = user('Mariam Adel', 'mariam@example.com', 'student1234', 'student');

    /* ── settings ───────────────────────────────────────────────────────── */
    const settings = {
      platform_name: 'Alpha Med', revenue_model: 'commission', commission_percent: '20',
      teacher_monthly_fee: '0', currency: 'EGP', allow_teacher_signup: '1',
      telegram_enabled: '0', support_email: 'hello@alphamed.app',
    };
    for (const [k, v] of Object.entries(settings)) {
      run('INSERT INTO settings (key, value) VALUES (?, ?)', k, v);
    }

    /* ── subjects ───────────────────────────────────────────────────────── */
    const subj = {};
    for (const [i, s] of [
      { slug: 'bio', name_en: 'Bio', name_ar: 'بايو', icon: 'book' },
      { slug: 'anatomy', name_en: 'Anatomy', name_ar: 'أناتومي', icon: 'layers' },
      { slug: 'microbiology', name_en: 'Microbiology', name_ar: 'مايكرو', icon: 'grid' },
    ].entries()) {
      subj[s.slug] = run('INSERT INTO subjects (slug, name_en, name_ar, icon, position) VALUES (?, ?, ?, ?, ?)',
        s.slug, s.name_en, s.name_ar, s.icon, i).id;
    }

    /* ── course builder ─────────────────────────────────────────────────── */
    function course(c) {
      const id = run(
        `INSERT INTO courses (slug, teacher_id, subject_id, title_en, title_ar, summary_en, summary_ar,
           description_en, description_ar, level, price_cents, currency, status, cover_a, cover_b, published_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'EGP', 'published', ?, ?, datetime('now'), datetime('now'))`,
        c.slug, c.teacher, subj[c.subject], c.title_en, c.title_ar, c.summary_en, c.summary_ar,
        c.description_en, c.description_ar, c.level, c.price, c.cover_a, c.cover_b,
      ).id;
      let pos = 0;
      for (const section of c.sections) {
        const sectionId = run('INSERT INTO sections (course_id, title_en, title_ar, position) VALUES (?, ?, ?, ?)',
          id, section.title_en, section.title_ar, pos++).id;
        let lpos = 0;
        for (const l of section.lectures) {
          run(`INSERT INTO lectures (course_id, section_id, kind, title_en, title_ar, video_url, file_path, duration_sec, size_bytes, position, is_preview)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            id, sectionId, l.kind || 'video', l.title_en, l.title_ar || '', l.video_url || '',
            l.file || '', l.duration || 0, l.size || 0, lpos++, l.preview ? 1 : 0);
        }
      }
      let qpos = 0;
      for (const quiz of c.quizzes) {
        const quizId = run(`INSERT INTO quizzes (course_id, title_en, title_ar, description_en, description_ar, pass_percent, position)
                            VALUES (?, ?, ?, ?, ?, ?, ?)`,
          id, quiz.title_en, quiz.title_ar || '', quiz.description_en || '', quiz.description_ar || '', quiz.pass || 60, qpos++).id;
        let qn = 0;
        for (const question of quiz.questions) {
          const questionId = run(`INSERT INTO questions (quiz_id, prompt_en, prompt_ar, explanation_en, explanation_ar, position)
                                  VALUES (?, ?, ?, ?, ?, ?)`,
            quizId, question.prompt_en, question.prompt_ar || '', question.explanation_en || '', question.explanation_ar || '', qn++).id;
          question.options.forEach((text, i) => {
            run('INSERT INTO options (question_id, text_en, text_ar, is_correct, position) VALUES (?, ?, ?, ?, ?)',
              questionId, text, (question.options_ar && question.options_ar[i]) || '', i === question.correct ? 1 : 0, i);
          });
        }
      }
      return id;
    }

    const V = (n, d) => ({ file: `media:videos/${n}.mp4`, duration: d });
    const P = (n) => ({ kind: 'pdf', file: `media:pdfs/${n}.pdf` });

    /* ── 1. Anatomy ─────────────────────────────────────────────────────── */
    const anatomyId = course({
      slug: 'anatomy-upper-limb', teacher: sabry, subject: 'anatomy', level: 'beginner', price: 0,
      title_en: 'Anatomy: The Upper Limb', title_ar: 'أناتومي: الطرف العلوي',
      summary_en: 'The whole upper limb in one course: shoulder, axilla, brachial plexus, arm, forearm and hand.',
      summary_ar: 'الطرف العلوي كامل في كورس واحد: الكتف، الإبط، الضفيرة العضدية، العضد، الساعد والإيد.',
      description_en: 'Built for first-year students who need the limb in their head before the exam, not after it.\n\nWe start with the bones you can actually palpate, then the axilla and its contents, then the brachial plexus the way it is examined. Every section ends with a handout and a short quiz so you can tell whether it landed.',
      description_ar: 'معمول لطلبة أولى اللي محتاجين الطرف العلوي يثبت في دماغهم قبل الامتحان مش بعده.\n\nبنبدأ بالعظام اللي بتتحس بالإيد، بعدها الإبط ومحتواه، وبعدها الضفيرة العضدية بالطريقة اللي بتتسأل بيها. كل قسم بيخلص بملزمة وكويز قصير تعرف بيه إذا كان وصل ولا لأ.',
      cover_a: '#115e59', cover_b: '#082f2e',
      sections: [
        {
          title_en: 'Shoulder & Axilla', title_ar: 'الكتف والإبط',
          lectures: [
            { ...T({ title_en: 'Introduction to the Upper Limb', title_ar: 'مقدمة في الطرف العلوي' }), ...V('upper-limb-brachial-plexus', 95), preview: true },
            { ...T({ title_en: 'The Axilla & Shoulder Region', title_ar: 'منطقة الإبط والكتف' }), ...V('upper-limb-axilla', 70) },
            { ...T({ title_en: 'Osteology of the Shoulder Girdle', title_ar: 'عظام حزام الكتف' }), ...P('upper-limb-osteology') },
          ],
        },
        {
          title_en: 'Brachial Plexus & Arm', title_ar: 'الضفيرة العضدية والعضد',
          lectures: [
            { ...T({ title_en: 'The Brachial Plexus', title_ar: 'الضفيرة العضدية' }), ...V('upper-limb-brachial-plexus', 95) },
            { ...T({ title_en: 'The Arm & Cubital Fossa', title_ar: 'العضد والحفرة المرفقية' }), ...V('upper-limb-axilla', 70) },
          ],
        },
        {
          title_en: 'The Hand', title_ar: 'الإيد',
          lectures: [
            { ...T({ title_en: 'The Hand: Bones & Spaces', title_ar: 'الإيد: العظام والمسافات' }), ...V('upper-limb-axilla', 70) },
          ],
        },
      ],
      quizzes: [{
        title_en: 'Upper Limb Checkpoint', title_ar: 'اختبار الطرف العلوي', pass: 60,
        description_en: 'Five questions on what you just watched. Every answer comes with the reason.',
        description_ar: 'خمس أسئلة على اللي اتفرجت عليه. كل إجابة معاها السبب.',
        questions: [
          { prompt_en: 'Which cord of the brachial plexus gives rise to the median nerve?', prompt_ar: 'أي حبل من الضفيرة العضدية بيعطي العصب المتوسط؟',
            options: ['Lateral and medial cords', 'Posterior cord', 'Lateral cord only', 'Medial cord only'], correct: 0,
            explanation_en: 'The median nerve is formed by two roots: one from the lateral cord and one from the medial cord, which join in front of the axillary artery.' },
          { prompt_en: 'A fracture at the junction of the middle and lateral thirds of the clavicle most threatens which structure?',
            prompt_ar: 'كسر في التقاء الثلث الأوسط بالوحشي من الترقوة بيهدد أي تركيب؟',
            options: ['The brachial plexus and subclavian vessels', 'The median nerve only', 'The axillary nerve', 'The radial artery'],
            correct: 0, explanation_en: 'The plexus and subclavian vessels run immediately behind the clavicle, so a displaced fracture can injure them. Always test sensation and pulses distally.' },
          { prompt_en: 'Which muscle initiates abduction of the shoulder in the first 15 degrees?', prompt_ar: 'أي عضلة بتبدأ رفع الكتف في أول ١٥ درجة؟',
            options: ['Supraspinatus', 'Deltoid', 'Teres major', 'Pectoralis major'], correct: 0,
            explanation_en: 'Supraspinatus starts abduction; deltoid takes over from about 15 degrees and is the main abductor.' },
          { prompt_en: 'The axillary nerve passes through which space?', prompt_ar: 'العصب الإبطي بيمر من أي مسافة؟',
            options: ['Quadrangular space', 'Cubital fossa', 'Carpal tunnel', 'Adductor canal'], correct: 0,
            explanation_en: 'It passes through the quadrangular space with the posterior circumflex humeral artery, which is why a surgical neck fracture can injure both.' },
          { prompt_en: 'Loss of sensation over the thenar eminence suggests injury to which nerve?', prompt_ar: 'فقدان الإحساس على رانفة الإبهام بيشير لإصابة أي عصب؟',
            options: ['Median nerve', 'Ulnar nerve', 'Radial nerve', 'Musculocutaneous nerve'], correct: 0,
            explanation_en: 'The palmar cutaneous branch of the median nerve supplies the thenar skin. The ulnar nerve supplies the little finger side instead.' },
        ],
      }],
    });

    /* ── 2. Bio ─────────────────────────────────────────────────────────── */
    const bioId = course({
      slug: 'bio-metabolism', teacher: mona, subject: 'bio', level: 'intermediate', price: 24900,
      title_en: 'Bio: Metabolism Essentials', title_ar: 'بايو: أساسيات الميتابوليزم',
      summary_en: 'Enzymes, glycolysis and the metabolic pathways that show up in every exam — explained with the clinical link.',
      summary_ar: 'الإنزيمات والجليكوليز ومسارات الميتابوليزم اللي بتتسأل في كل امتحان — ومعاها الربط السريري.',
      description_en: 'Biochemistry is where students memorise without understanding, and then lose the questions that ask why.\n\nThis course walks the pathways with the arrows and the enzymes in the right order, then attaches each one to a case: what happens when the enzyme is missing, and what you would see in the lab.',
      description_ar: 'الكيمياء الحيوية هي المادة اللي الطلبة بيحفظوها من غير فهم، وبعدها بيغلطوا في الأسئلة اللي بتسأل ليه.\n\nالكورس بيمشي على المسارات بالأسهم والإنزيمات بالترتيب، وبعدها بيربط كل واحد بحالة: بيحصل إيه لو الإنزيم ناقص، وهتشوف إيه في التحاليل.',
      cover_a: '#0e7490', cover_b: '#083344',
      sections: [
        {
          title_en: 'Enzymes', title_ar: 'الإنزيمات',
          lectures: [
            { ...T({ title_en: 'Enzymes: Kinetics & Inhibition', title_ar: 'الإنزيمات: الحركة والتثبيط' }), ...V('bio-enzymes', 78), preview: true },
            { ...T({ title_en: 'Metabolism Handout — Enzymes & Glycolysis', title_ar: 'ملزمة الميتابوليزم' }), ...P('bio-metabolism') },
          ],
        },
        {
          title_en: 'Carbohydrate Metabolism', title_ar: 'تمثيل الكربوهيدرات',
          lectures: [
            { ...T({ title_en: 'Glycolysis Step by Step', title_ar: 'الجليكوليز خطوة بخطوة' }), ...V('bio-glycolysis', 92) },
            { ...T({ title_en: 'Regulation of Glycolysis', title_ar: 'تنظيم الجليكوليز' }), ...V('bio-glycolysis', 92) },
          ],
        },
        {
          title_en: 'Lipid Metabolism', title_ar: 'تمثيل الدهون',
          lectures: [
            { ...T({ title_en: 'Fatty Acid Oxidation', title_ar: 'أكسدة الأحماض الدهنية' }), ...V('bio-enzymes', 78) },
          ],
        },
      ],
      quizzes: [{
        title_en: 'Enzymes & Glycolysis Quiz', title_ar: 'كويز الإنزيمات والجليكوليز', pass: 60,
        description_en: 'Six questions, graded instantly, with the explanation for each.',
        description_ar: 'ست أسئلة، بتتصحح فورًا، ومع كل واحد شرح.',
        questions: [
          { prompt_en: 'A competitive inhibitor changes which kinetic parameter?', prompt_ar: 'المثبط التنافسي بيغيّر أي عامل حركي؟',
            options: ['Km increases, Vmax unchanged', 'Vmax falls, Km unchanged', 'Both fall', 'Neither changes'], correct: 0,
            explanation_en: 'The inhibitor competes for the active site, so more substrate is needed to reach half Vmax (Km rises), but saturating substrate restores Vmax.' },
          { prompt_en: 'What is the net ATP yield of glycolysis per molecule of glucose?', prompt_ar: 'صافي ATP من الجليكوليز لكل جزيء جلوكوز؟',
            options: ['2 ATP and 2 NADH', '4 ATP and 2 NADH', '2 ATP and 4 NADH', '38 ATP'], correct: 0,
            explanation_en: 'Four ATP are produced in the payoff phase but two are spent in the investment phase, leaving a net of 2 ATP plus 2 NADH.' },
          { prompt_en: 'Which enzyme is the main rate-limiting step of glycolysis?', prompt_ar: 'أي إنزيم هو الخطوة المحددة لسرعة الجليكوليز؟',
            options: ['Phosphofructokinase-1', 'Hexokinase', 'Pyruvate kinase', 'Aldolase'], correct: 0,
            explanation_en: 'PFK-1 is inhibited by ATP and citrate and activated by AMP and fructose-2,6-bisphosphate, so it sets the pace of the pathway.' },
          { prompt_en: 'Why do red blood cells produce lactate rather than oxidising pyruvate?', prompt_ar: 'ليه كرات الدم الحمراء بتنتج لاكتات بدل أكسدة البيروفات؟',
            options: ['They have no mitochondria', 'They lack glucose', 'They have excess oxygen', 'They lack lactate dehydrogenase'], correct: 0,
            explanation_en: 'Without mitochondria there is no Krebs cycle or electron transport, so NADH is regenerated by reducing pyruvate to lactate.' },
          { prompt_en: 'A low Km value means the enzyme has:', prompt_ar: 'قيمة Km المنخفضة معناها إن الإنزيم عنده:',
            options: ['High affinity for the substrate', 'Low affinity for the substrate', 'A higher Vmax', 'No activity'], correct: 0,
            explanation_en: 'Km is the substrate concentration at half Vmax; the lower it is, the less substrate is needed, so affinity is higher.' },
          { prompt_en: 'Statins act as which kind of inhibitor of HMG-CoA reductase?', prompt_ar: 'الستاتينات بتشتغل كأي نوع من المثبطات لإنزيم HMG-CoA reductase؟',
            options: ['Competitive', 'Non-competitive', 'Uncompetitive', 'Irreversible alkylating'], correct: 0,
            explanation_en: 'They resemble the substrate HMG-CoA and compete for the active site, which is why higher substrate can partially overcome them.' },
        ],
      }],
    });

    /* ── 3. Microbiology ────────────────────────────────────────────────── */
    const microId = course({
      slug: 'micro-bacteriology', teacher: hany, subject: 'microbiology', level: 'intermediate', price: 17900,
      title_en: 'Micro: Bacteriology & Antibiotics', title_ar: 'مايكرو: البكتيريا والمضادات الحيوية',
      summary_en: 'From the Gram stain to the antibiotic choice, organised by the organism and not by the textbook chapter.',
      summary_ar: 'من صبغة جرام لاختيار المضاد الحيوي، مرتب على حسب الكائن مش على حسب فصل الكتاب.',
      description_en: 'Microbiology is mostly memory work until it is organised properly. This course groups organisms by how they are identified, then attaches the antibiotic that is actually used and the resistance that breaks it.',
      description_ar: 'المايكرو في الأساس حفظ، لحد ما تترتب صح. الكورس بيجمع الكائنات على حسب طريقة التعرف عليها، وبعدها بيحط المضاد المستخدم فعلاً والمقاومة اللي بتكسره.',
      cover_a: '#0f766e', cover_b: '#0a2f2b',
      sections: [
        {
          title_en: 'Structure & Staining', title_ar: 'التركيب والصبغات',
          lectures: [
            { ...T({ title_en: 'Bacterial Staining', title_ar: 'صبغات البكتيريا' }), ...V('bacteriology-staining', 60), preview: true },
            { ...T({ title_en: 'Bacteriology Handout', title_ar: 'ملزمة البكتيريا' }), ...P('micro-bacteriology') },
          ],
        },
        {
          title_en: 'Culture & Identification', title_ar: 'الزرع والتعرف',
          lectures: [
            { ...T({ title_en: 'Culture Media & Haemolysis', title_ar: 'بيئات الزرع والتحلل الدموي' }), ...V('bacteriology-staining', 60) },
          ],
        },
        {
          title_en: 'Antibiotics', title_ar: 'المضادات الحيوية',
          lectures: [
            { ...T({ title_en: 'Choosing an Antibiotic', title_ar: 'اختيار المضاد الحيوي' }), ...V('bacteriology-staining', 60) },
          ],
        },
      ],
      quizzes: [{
        title_en: 'Bacteriology Checkpoint', title_ar: 'اختبار البكتيريا', pass: 60,
        description_en: 'Five questions on staining, media and antibiotics.',
        description_ar: 'خمس أسئلة على الصبغات والبيئات والمضادات.',
        questions: [
          { prompt_en: 'A Gram-negative organism appears which colour under the microscope?', prompt_ar: 'البكتيريا سالبة جرام بتظهر بأي لون تحت الميكروسكوب؟',
            options: ['Pink', 'Purple', 'Green', 'Colourless'], correct: 0,
            explanation_en: 'The thin peptidoglycan layer loses the crystal violet on decolourisation and takes up the pink safranin counterstain.' },
          { prompt_en: 'Which medium is selective for Gram-negative bacilli and shows lactose fermentation?', prompt_ar: 'أي بيئة انتقائية للعصيات سالبة جرام وبتوضح تخمر اللاكتوز؟',
            options: ['MacConkey agar', 'Blood agar', 'Mannitol salt agar', 'Chocolate agar'], correct: 0,
            explanation_en: 'Bile salts and crystal violet inhibit Gram-positives, and lactose fermenters produce acid that turns the colonies pink.' },
          { prompt_en: 'Endotoxin is which component of Gram-negative bacteria?', prompt_ar: 'الإندوتوكسين هو أي مكوّن في البكتيريا سالبة جرام؟',
            options: ['Lipid A of lipopolysaccharide', 'Peptidoglycan', 'Teichoic acid', 'Capsular polysaccharide'], correct: 0,
            explanation_en: 'Lipid A is the toxic portion of LPS in the outer membrane, released when the cell lyses, and drives the fever and shock of Gram-negative sepsis.' },
          { prompt_en: 'Which organism is acid-fast on Ziehl–Neelsen staining?', prompt_ar: 'أي كائن بيبقى صامد للحمض بصبغة زيل-نيلسن؟',
            options: ['Mycobacterium tuberculosis', 'Staphylococcus aureus', 'Escherichia coli', 'Streptococcus pyogenes'], correct: 0,
            explanation_en: 'Mycolic acids in the cell wall hold the carbol fuchsin even after acid-alcohol, so the bacilli stay red against a blue background.' },
          { prompt_en: 'Mannitol salt agar is selective for which group?', prompt_ar: 'بيئة الملح والمانيتول انتقائية لأي مجموعة؟',
            options: ['Staphylococci', 'Streptococci', 'Pseudomonas', 'Clostridia'], correct: 0,
            explanation_en: 'The high salt concentration inhibits most other organisms; S. aureus grows and ferments mannitol, turning the medium yellow.' },
        ],
      }],
    });

    /* ── enrolments + progress ──────────────────────────────────────────── */
    const enrol = (uid, cid, status, amount, fee, share) => run(
      `INSERT INTO enrollments (user_id, course_id, payment_status, amount_cents, currency, provider, platform_fee_cents, teacher_share_cents, created_at, paid_at)
       VALUES (?, ?, ?, ?, 'EGP', ?, ?, ?, datetime('now', ?), ?)`,
      uid, cid, status, amount, status === 'paid' ? 'stub' : 'free', fee, share,
      `-${Math.floor(Math.random() * 20) + 2} days`, status === 'free' ? null : new Date().toISOString(),
    );

    enrol(student, anatomyId, 'free', 0, 0, 0);
    enrol(student, bioId, 'paid', 24900, 4980, 19920);
    enrol(sara, anatomyId, 'free', 0, 0, 0);
    enrol(omar, bioId, 'paid', 24900, 4980, 19920);
    enrol(omar, microId, 'paid', 17900, 3580, 14320);
    enrol(mariam, microId, 'paid', 17900, 3580, 14320);
    enrol(mariam, anatomyId, 'free', 0, 0, 0);

    const lecturesOf = (cid) => all('SELECT id FROM lectures WHERE course_id = ? ORDER BY position', cid);
    const markDone = (uid, cid, count, partial = 0) => {
      const list = lecturesOf(cid);
      list.slice(0, count).forEach((l, i) => {
        run(`INSERT INTO progress (user_id, lecture_id, course_id, position_sec, completed, updated_at)
             VALUES (?, ?, ?, ?, 1, datetime('now', ?))`, uid, l.id, cid, 0, `-${(count - i) * 2} hours`);
      });
      if (list[count]) {
        run(`INSERT INTO progress (user_id, lecture_id, course_id, position_sec, completed, updated_at)
             VALUES (?, ?, ?, ?, 0, datetime('now'))`, uid, list[count].id, cid, partial);
      }
    };
    markDone(student, anatomyId, 4, 312);
    markDone(student, bioId, 2, 96);
    markDone(omar, bioId, 5, 0);
    markDone(mariam, microId, 1, 41);

    run(`INSERT INTO quiz_attempts (user_id, quiz_id, course_id, correct_count, total_count, score_percent, answers_json, created_at)
         SELECT ?, q.id, q.course_id, 4, 5, 80, '{}', datetime('now','-3 days') FROM quizzes q WHERE q.course_id = ?`, student, anatomyId);
    run(`INSERT INTO quiz_attempts (user_id, quiz_id, course_id, correct_count, total_count, score_percent, answers_json, created_at)
         SELECT ?, q.id, q.course_id, 5, 6, 83, '{}', datetime('now','-1 days') FROM quizzes q WHERE q.course_id = ?`, student, bioId);
    run(`INSERT INTO quiz_attempts (user_id, quiz_id, course_id, correct_count, total_count, score_percent, answers_json, created_at)
         SELECT ?, q.id, q.course_id, 3, 5, 60, '{}', datetime('now','-2 days') FROM quizzes q WHERE q.course_id = ?`, omar, bioId);

    log(`[seed] users=${all('SELECT id FROM users').length} courses=3 lectures=${all('SELECT id FROM lectures').length} quizzes=${all('SELECT id FROM quizzes').length}`);
    return { admin, sabry, mona, hany, student, anatomyId, bioId, microId };
  });
}

if (require.main === module) {
  const force = process.argv.includes('--force');
  const existing = get('SELECT COUNT(*) AS n FROM users');
  if (Number(existing.n) > 0 && !force) {
    console.log('[seed] database already has data. Use "npm run reset" to wipe and re-seed.');
  } else {
    seed({ force, quiet: false });
    console.log('[seed] done. Log in as admin@alphamed.app / admin1234');
  }
}

module.exports = { seed, wipe };
