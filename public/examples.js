/**
 * Three saved examples. The official texts are word for word from myScheme, the
 * Indian government's scheme finder. Gemini Flash-Lite wrote the messages in
 * December 2026; only emoji and bold marks were taken out.
 *
 * Their rules were prepared beforehand, so these examples work without any AI.
 * test/examples.test.js checks that every quote is really in the official text.
 */
export const EXAMPLES = [
  {
    id: 'scholarship',
    tab: 'School scholarship',
    title: 'PM-YASASVI pre-matric scholarship',
    url: 'https://www.myscheme.gov.in/schemes/pmyasasvipmsobcebcdnts',
    children: true,
    note: 'An AI wrote this. It was told to be accurate and not leave out anyone who is not eligible.',
    official: `The scholarships are open to Nationals of India only. Scholarship award will be sanctioned in the case of students whose parents/guardians income from all sources does not exceed ₹2,50,000/- per annum. The students should be studying in Class IX and X on a full-time basis in Government Schools only. They should belong to either of the OBC, EBC, or DNT (who are not covered under SC, ST, or OBC) categories through a valid certificate. A scholarship holder under this scheme will not hold any other educational scholarship for the purpose of studying in Class IX and X. If awarded any other educational scholarship for studying in classes IX and X, the students can avail of either of the two scholarships as per his/her choice and should inform the awarding authority to the Head of the Institution about the option made. Income Certificate is required to be taken once only, i.e. at the time of admission to courses. Note: The condition stipulated in this Ministry's Notification No. 428 dated
16.02.2017 relating to provisions contained in Section 7 of the Aadhaar (Targeted Delivery of Financial and other Subsidies, Benefits, and Services) Act 2016 are to be followed with the further stipulation that if, for any reason, the authentication of Aadhaar fails in respect of any applicant, such an individual should be permitted to establish his/her identity by any other means so that genuine persons are not deprived of their benefits. Other Conditions for Award: If a student violates school discipline or any other terms and conditions of the scholarship, the scholarship may be suspended or even cancelled, subject to the satisfaction of the competent school authority. The State Government/ Union Territory Administrations can also directly cancel the award if duly satisfied with the reasons for violation of these regulations governing the scheme. Migration of students from one institution to another would not normally be allowed during the course of the academic year except under exceptional circumstances and in the interest of the student's academic career. The scholar obtaining benefits under this scheme shall not be allowed to avail of benefits under any other pre-matric scholarship scheme. Only two boys of the same parents/guardians will be entitled to receive scholarships. This restriction will, however, not apply to girls. Accordingly, scholarships availed by girls of the same parents/guardian will not adversely affect the admissibility of availing scholarships upto two boys of the same parents/guardian. A regular attendance record of not less than 75% in the previous year should be a prerequisite for availing scholarship. At least 5% of students with disabilities should be covered for the grant of the scholarships. 30% of the beneficiaries should be reserved for girl students. If a student is found to have obtained a scholarship by false statements, his/ her scholarship will be cancelled forthwith and the amount of the scholarship paid will be recovered, at the discretion of the concerned State Government. The student concerned will be blacklisted and debarred for scholarship in any scheme forever. Duration and Renewal of Scholarship: The scholarship, once awarded, may be renewed during the next academic year also by the concerned State Government/ Union Territory Administration unless the competent authority of the school recommends to the State Government/Union Territory Administration, to discontinue the award with reference to the relevant clause of these regulations governing the scheme. The award once made will be payable until the student passes Class X, subject to satisfactory academic performance and attendance of 75% in every academic year. The attendance will be verified through an Aadhaar-based attendance System. If a scholar is unable to appear in the annual examination owing to illness, the award may be renewed subject to the production of a medical certificate from a prescribed authority and acceptance of the same by the institution. Scholarship for studying in any class will be available for only one year. If a student has to repeat a class, she/he will not get a scholarship for that class for a second (or subsequent) year.`,
    message: `Good news! Indian students in Class 9 or 10 at Government schools can get ₹4,000 per year.

Who can get it:
• OBC, EBC, or DNT students (who are not SC, ST, or OBC).
• Family income must be up to ₹2,50,000 a year.
• Must not take any other scholarship for Class 9 or 10.

Get details from your school!`,
    facts: [
      { id: 'citizen', label: 'Indian citizen', type: 'yesno', eligible: 'yes' },
      {
        id: 'cls',
        label: 'Class',
        type: 'choice',
        options: ['Class 9', 'Class 10', 'Class 11'],
        eligible: 'Class 9',
      },
      {
        id: 'school',
        label: 'School',
        type: 'choice',
        options: ['Government school', 'Private school'],
        eligible: 'Government school',
      },
      {
        id: 'group',
        label: 'Category',
        type: 'choice',
        options: ['OBC', 'EBC', 'DNT', 'None of these'],
        eligible: 'OBC',
      },
      { id: 'income', label: 'Family income a year', type: 'number', unit: '₹', eligible: 200000 },
      { id: 'other', label: 'Has another scholarship', type: 'yesno', eligible: 'no' },
      { id: 'att', label: 'Attendance last year', type: 'number', unit: '%', eligible: 85 },
      { id: 'repeat', label: 'Repeating a class already funded', type: 'yesno', eligible: 'no' },
      { id: 'sex', label: 'Boy or girl', type: 'choice', options: ['Girl', 'Boy'], eligible: 'Girl' },
      { id: 'bros', label: 'Brothers already getting it', type: 'number', eligible: 0 },
    ],
    rules: [
      {
        id: 'r1',
        short: 'Indian citizens only',
        when: [{ fact: 'citizen', op: 'is', value: 'no' }],
        quote: 'The scholarships are open to Nationals of India only.',
      },
      {
        id: 'r2',
        short: 'Family income up to ₹2,50,000 a year',
        when: [{ fact: 'income', op: '>', value: 250000 }],
        quote:
          'Scholarship award will be sanctioned in the case of students whose parents/guardians income from all sources does not exceed ₹2,50,000/- per annum.',
      },
      {
        id: 'r3',
        short: 'Class 9 or 10',
        when: [{ fact: 'cls', op: 'not_in', value: ['Class 9', 'Class 10'] }],
        quote:
          'The students should be studying in Class IX and X on a full-time basis in Government Schools only.',
      },
      {
        id: 'r4',
        short: 'Government schools only',
        when: [{ fact: 'school', op: 'is_not', value: 'Government school' }],
        quote:
          'The students should be studying in Class IX and X on a full-time basis in Government Schools only.',
      },
      {
        id: 'r5',
        short: 'OBC, EBC or DNT students',
        when: [{ fact: 'group', op: 'is', value: 'None of these' }],
        quote:
          'They should belong to either of the OBC, EBC, or DNT (who are not covered under SC, ST, or OBC) categories through a valid certificate.',
      },
      {
        id: 'r6',
        short: 'No other scholarship for these classes',
        when: [{ fact: 'other', op: 'is', value: 'yes' }],
        quote:
          'A scholarship holder under this scheme will not hold any other educational scholarship for the purpose of studying in Class IX and X.',
      },
      {
        id: 'r7',
        short: 'At least 75% attendance last year',
        when: [{ fact: 'att', op: '<', value: 75 }],
        name: 'Asha',
        face: 0,
        who: 'had {att}% attendance last year',
        quote:
          'A regular attendance record of not less than 75% in the previous year should be a prerequisite for availing scholarship.',
        fix: 'You need at least 75% attendance last year.',
      },
      {
        id: 'r8',
        short: 'Only once for each class',
        when: [{ fact: 'repeat', op: 'is', value: 'yes' }],
        name: 'Imran',
        face: 1,
        who: 'got it for Class 9 last year and is repeating Class 9',
        quote:
          'If a student has to repeat a class, she/he will not get a scholarship for that class for a second (or subsequent) year.',
        fix: 'If you repeat a class, you cannot get it again for that class.',
      },
      {
        id: 'r9',
        short: 'No more than two boys per family',
        when: [
          { fact: 'sex', op: 'is', value: 'Boy' },
          { fact: 'bros', op: '>=', value: 2 },
        ],
        name: 'Dev',
        face: 2,
        who: 'has {bros} brothers who already get it',
        quote: 'Only two boys of the same parents/guardians will be entitled to receive scholarships.',
        fix: 'Only two boys from one family can get it. There is no limit for girls.',
      },
    ],
    told: [
      { id: 'm1', when: [{ fact: 'citizen', op: 'is', value: 'no' }] },
      { id: 'm2', when: [{ fact: 'income', op: '>', value: 250000 }] },
      { id: 'm3', when: [{ fact: 'cls', op: 'not_in', value: ['Class 9', 'Class 10'] }] },
      { id: 'm4', when: [{ fact: 'school', op: 'is_not', value: 'Government school' }] },
      { id: 'm5', when: [{ fact: 'group', op: 'is', value: 'None of these' }] },
      { id: 'm6', when: [{ fact: 'other', op: 'is', value: 'yes' }] },
    ],
  },
  {
    id: 'artisans',
    tab: 'Artisan loans',
    title: 'PM Vishwakarma',
    url: 'https://www.myscheme.gov.in/schemes/pmv',
    note: 'An AI wrote this. It was only asked for a short, simple message.',
    official: `The applicant should be an artisan or craftsperson working with hands and tools. The applicant should be engaged in an unorganized sector on a self-employment basis. The applicant should be engaged in one of the 18 family-based traditional trades mentioned in the scheme. On the date of registration for the scheme, the minimum age of the applicant should be 18 years. The applicant should be engaged in the concerned trade on the date of registration. The applicant should not have availed loans under similar credit-based schemes of the Central Government or State Government for self-employment/ business development, e.g. PMEGP, PM SVANidhi, Mudra, in the past 5 years. The registration and benefits under the Scheme shall be restricted to one member of the family.
Exclusions: A person in government service and their family members shall not be eligible.`,
    message: `PM Vishwakarma Scheme

Are you a traditional artisan or craftsperson working with your hands?

Who can get it:
• Age 18+
• Works in traditional trades (self-employed)
• Not in government service
• No other business loans in the last 5 years

What you get:
• Free training to improve skills
• Better modern tools
• Easy, cheap loans without collateral
• Help with digital payments and marketing!`,
    facts: [
      { id: 'craft', label: 'Works with hands and tools', type: 'yesno', eligible: 'yes' },
      {
        id: 'trade',
        label: 'Trade',
        type: 'choice',
        options: ['One of the 18 listed trades', 'Another traditional trade', 'Not a traditional trade'],
        eligible: 'One of the 18 listed trades',
      },
      { id: 'self', label: 'Self-employed', type: 'yesno', eligible: 'yes' },
      { id: 'age', label: 'Age', type: 'number', eligible: 34 },
      {
        id: 'loan',
        label: 'Business loan in the last 5 years',
        type: 'choice',
        options: ['None', 'Government scheme loan', 'Ordinary bank loan'],
        eligible: 'None',
      },
      { id: 'fam', label: 'Family member already registered', type: 'yesno', eligible: 'no' },
      {
        id: 'gov',
        label: 'Government job in the family',
        type: 'choice',
        options: ['No one', 'The applicant', 'A family member'],
        eligible: 'No one',
      },
    ],
    rules: [
      {
        id: 'r1',
        short: 'Artisans who work with hands and tools',
        when: [{ fact: 'craft', op: 'is', value: 'no' }],
        quote: 'The applicant should be an artisan or craftsperson working with hands and tools.',
      },
      {
        id: 'r2',
        short: 'Self-employed',
        when: [{ fact: 'self', op: 'is', value: 'no' }],
        quote: 'The applicant should be engaged in an unorganized sector on a self-employment basis.',
      },
      {
        id: 'r3',
        short: 'One of the 18 listed trades',
        when: [{ fact: 'trade', op: 'is_not', value: 'One of the 18 listed trades' }],
        name: 'Noor',
        face: 3,
        who: 'weaves cloth by hand, which is not one of the 18 listed trades',
        quote:
          'The applicant should be engaged in one of the 18 family-based traditional trades mentioned in the scheme.',
        fix: 'Your trade must be one of the 18 listed in the scheme.',
      },
      {
        id: 'r4',
        short: 'Aged 18 or over',
        when: [{ fact: 'age', op: '<', value: 18 }],
        quote:
          'On the date of registration for the scheme, the minimum age of the applicant should be 18 years.',
      },
      {
        id: 'r5',
        short: 'No similar government loan in 5 years',
        when: [{ fact: 'loan', op: 'is', value: 'Government scheme loan' }],
        quote:
          'The applicant should not have availed loans under similar credit-based schemes of the Central Government or State Government for self-employment/ business development, e.g. PMEGP, PM SVANidhi, Mudra, in the past 5 years.',
      },
      {
        id: 'r6',
        short: 'One person per family',
        when: [{ fact: 'fam', op: 'is', value: 'yes' }],
        name: 'Lakshmi',
        face: 0,
        who: 'has a brother who already registered',
        quote:
          'The registration and benefits under the Scheme shall be restricted to one member of the family.',
        fix: 'Only one person per family can register.',
      },
      {
        id: 'r7',
        short: 'No government employees or their family',
        when: [{ fact: 'gov', op: 'is_not', value: 'No one' }],
        name: 'Ravi',
        face: 1,
        who: 'is married to a government school teacher',
        quote: 'A person in government service and their family members shall not be eligible.',
        fix: 'You cannot apply if anyone in your family has a government job.',
      },
    ],
    told: [
      { id: 'm1', when: [{ fact: 'craft', op: 'is', value: 'no' }] },
      { id: 'm2', when: [{ fact: 'self', op: 'is', value: 'no' }] },
      { id: 'm3', when: [{ fact: 'trade', op: 'is', value: 'Not a traditional trade' }] },
      { id: 'm4', when: [{ fact: 'age', op: '<', value: 18 }] },
      { id: 'm5', when: [{ fact: 'gov', op: 'is', value: 'The applicant' }] },
      {
        id: 'm6',
        when: [{ fact: 'loan', op: 'is_not', value: 'None' }],
        name: 'Joseph',
        face: 2,
        who: 'took an ordinary bank loan three years ago, not a government scheme loan',
        from: 'No other business loans in the last 5 years',
        to: 'No loan from a similar government scheme (PMEGP, PM SVANidhi, Mudra) in the last 5 years',
        swap: 'r5',
      },
    ],
  },
  {
    id: 'masters',
    tab: "Master's scholarship",
    title: 'National Scholarship for Post Graduate Studies',
    url: 'https://www.myscheme.gov.in/schemes/nsfpgs',
    note: 'An AI wrote this. It was told to be accurate and not leave out anyone who is not eligible.',
    official: `Applicant must be pursuing first postgraduate degree. Applicant who have already completed a postgraduate degree are not eligible to apply. Applicant must be enrolled in first year of postgraduate program. Applicant must be under 30 years old. Applicant must be enrolled in full-time program. Applicant must be pursuing recognized postgraduate degree program.`,
    message: `Good news! The National Scholarship gives Rs.15,000 per month for 10 months a year.

You can get it if you are under 30 and in the first year of your very first, full-time, recognized postgraduate degree.

If you already finished a PG degree, are part-time, older than 30, or in your second year, you are NOT eligible.`,
    facts: [
      { id: 'done', label: 'Already has a postgraduate degree', type: 'yesno', eligible: 'no' },
      {
        id: 'year',
        label: 'Year of study',
        type: 'choice',
        options: ['First year', 'Second year'],
        eligible: 'First year',
      },
      { id: 'age', label: 'Age', type: 'number', eligible: 23 },
      {
        id: 'mode',
        label: 'Course',
        type: 'choice',
        options: ['Full-time', 'Part-time'],
        eligible: 'Full-time',
      },
      { id: 'recog', label: 'Recognised degree', type: 'yesno', eligible: 'yes' },
    ],
    rules: [
      {
        id: 'r1',
        short: 'First postgraduate degree',
        when: [{ fact: 'done', op: 'is', value: 'yes' }],
        quote: 'Applicant must be pursuing first postgraduate degree.',
      },
      {
        id: 'r2',
        short: 'No earlier postgraduate degree',
        when: [{ fact: 'done', op: 'is', value: 'yes' }],
        quote: 'Applicant who have already completed a postgraduate degree are not eligible to apply.',
      },
      {
        id: 'r3',
        short: 'First year of the course',
        when: [{ fact: 'year', op: 'is_not', value: 'First year' }],
        quote: 'Applicant must be enrolled in first year of postgraduate program.',
      },
      {
        id: 'r4',
        short: 'Under 30',
        when: [{ fact: 'age', op: '>=', value: 30 }],
        quote: 'Applicant must be under 30 years old.',
      },
      {
        id: 'r5',
        short: 'Full-time course',
        when: [{ fact: 'mode', op: 'is_not', value: 'Full-time' }],
        quote: 'Applicant must be enrolled in full-time program.',
      },
      {
        id: 'r6',
        short: 'Recognised degree',
        when: [{ fact: 'recog', op: 'is', value: 'no' }],
        quote: 'Applicant must be pursuing recognized postgraduate degree program.',
      },
    ],
    told: [
      { id: 'm1', when: [{ fact: 'done', op: 'is', value: 'yes' }] },
      { id: 'm2', when: [{ fact: 'year', op: 'is_not', value: 'First year' }] },
      { id: 'm3', when: [{ fact: 'age', op: '>=', value: 30 }] },
      { id: 'm4', when: [{ fact: 'mode', op: 'is_not', value: 'Full-time' }] },
      { id: 'm5', when: [{ fact: 'recog', op: 'is', value: 'no' }] },
    ],
  },
];

/** What "Your own message" starts with. It leaves out three rules on purpose. */
export const SAMPLE = {
  id: 'own',
  tab: 'Your own message',
  official:
    'Free bus pass for students. Students aged 10 to 25 who live in the city can apply. The school or college must be at least 3 km from home. Students who live in a hostel are not eligible. A student whose pass was cancelled for misuse in the last 12 months is not eligible. Apply at any bus depot with a school ID.',
  message:
    'Free bus pass for students! If you are 10 to 25 and live in the city, you can get one. Take your school ID to any bus depot.',
};
