import type { ToneHint } from '../utils/voiceDirection';
import { paragraphsToSrt } from '../utils/srtParser';

export interface StoryParagraph {
  id: string;
  textBn: string;
  translationEn: string;
  toneHint: ToneHint;
}

export interface FaithStory {
  id: string;
  number: string;
  titleBn: string;
  titleEn: string;
  subtitle: string;
  theme: string;
  era: string;
  imageUrl: string;
  imageCaption: string;
  moralNoteEn: string;
  paragraphs: StoryParagraph[];
  srtText: string;
}

const RAW_STORIES: Array<Omit<FaithStory, 'srtText'>> = [
  {
    id: 'sudama-krishna-bhakti',
    number: '01',
    titleBn: 'শ্রীকৃষ্ণ ও সুদামার নিঃস্বার্থ ভক্তি',
    titleEn: 'Sri Krishna and the Devotion of Sudama',
    subtitle:
      'A gentle twilight narration on humility, selfless friendship, and how Bhagavan honors pure bhakti over wealth.',
    theme: 'Bhakti & Humility',
    era: 'Srimad Bhagavatam',
    imageUrl: '/src/assets/images/hero_lantern_manuscript_1795681513605.jpg',
    imageCaption: 'Plate I — Quiet evening lamp and sacred palm-leaf manuscript.',
    moralNoteEn:
      'Bhagavan Sri Krishna never measures the size of an offering; He receives only the love and humility within the heart.',
    paragraphs: [
      {
        id: 'sudama-1',
        toneHint: 'opening',
        textBn:
          'ওঁ নমো ভগবতে বাসুদেবায়... সন্ধ্যা নামলে ঘরের প্রদীপটি যখন মৃদু আলো ছড়ায়, তখন চলো আমরা শুনি এক অপূর্ব ভক্তির গল্প। এটি ভগবান শ্রীকৃষ্ণ... এবং তাঁর দরিদ্র বাল্যবন্ধু সুদামার করুণাময় কাহিনী।',
        translationEn:
          'Om Namo Bhagavate Vasudevaya... When twilight settles and the household lamp casts a soft glow, let us listen to a quiet story of devotion. It is the tender tale of Bhagavan Sri Krishna... and his humble childhood friend Sudama.',
      },
      {
        id: 'sudama-2',
        toneHint: 'middle',
        textBn:
          'বহু বছর আগের কথা... সুদামা ছিলেন অত্যন্ত সরল, ধর্মপরায়ণ এক ব্রাহ্মণ। সংসারে অভাব থাকলেও, তাঁর হৃদয়ে ছিল ভগবান নারায়ণের প্রতি অটল ভক্তি। একদিন স্ত্রীর অনুরোধে তিনি দ্বারকার পথে রওনা হলেন... সঙ্গে নিলেন কেবল সামান্য চিড়ে, একটি পুরোনো কাপড়ে বাঁধা।',
        translationEn:
          'Many years ago... Sudama was a simple, devout soul. Though poverty lingered in his home, his heart held unwavering devotion to Bhagavan Narayana. One day, at his wife’s gentle urging, he walked toward Dwarka... carrying only a handful of flattened rice tied in a worn cloth.',
      },
      {
        id: 'sudama-3',
        toneHint: 'moral',
        textBn:
          'দ্বারকার রাজপ্রাসাদে পৌঁছে সুদামা লজ্জায় সঙ্কুচিত হয়ে দাঁড়ালেন। কিন্তু দূর থেকেই সুদামাকে দেখে ভগবান শ্রীকৃষ্ণ সিংহাসন ছেড়ে ছুটে এলেন... পরম মমতায় বন্ধুকে আলিঙ্গন করলেন, আর নিজের হাতে তাঁর ধূলিমলিন পা ধুয়ে দিলেন। তারপর সুদামার লুকিয়ে রাখা সেই সামান্য চিড়ে তিনি পরম তৃপ্তিতে গ্রহণ করলেন।',
        translationEn:
          'Reaching the palace of Dwarka, Sudama stood shyly in hesitation. Yet seeing him from afar, Bhagavan Sri Krishna left His throne and hurried forward... embracing His friend with deep tenderness and washing his dusty feet. Then He accepted the modest flattened rice with serene joy.',
      },
      {
        id: 'sudama-4',
        toneHint: 'closing',
        textBn:
          'মনে রেখো... ভগবান বাহ্যিক ঐশ্বর্য চান না, তিনি দেখেন কেবল ভক্তের নিঃস্বার্থ ভালোবাসা। ওঁ শান্তি... আজকের এই সন্ধ্যা ভক্তি আর প্রশান্তিতে ভরে থাকুক...',
        translationEn:
          'Remember... the Divine asks for no worldly splendor, looking only for selfless devotion in the heart. Om Shanti... may this quiet evening rest in peace and grace...',
      },
    ],
  },
  {
    id: 'prahlada-steadfast-faith',
    number: '02',
    titleBn: 'ভক্ত প্রহ্লাদের অটল বিশ্বাস',
    titleEn: 'The Steadfast Faith of Prahlada',
    subtitle:
      'How quiet remembrance of Narayana brings inner fearlessness and peace amid every storm.',
    theme: 'Faith & Fearlessness',
    era: 'Vishnu Purana',
    imageUrl: '/src/assets/images/story_starlit_desert_1795681514339.jpg',
    imageCaption: 'Plate II — Still night sky and crescent light over quiet horizons.',
    moralNoteEn:
      'When the heart remembers Narayana in stillness, no outer darkness can disturb its peace.',
    paragraphs: [
      {
        id: 'prahlada-1',
        toneHint: 'opening',
        textBn:
          'ওঁ নারায়ণায় নমঃ... রাতের আকাশ যেমন শান্ত ও গভীর, তেমনি শান্ত ছিল ছোট্ট প্রহ্লাদের হৃদয়। আসো, আজ আমরা শুনি ভক্ত প্রহ্লাদের... অটল বিশ্বাসের পবিত্র গল্প।',
        translationEn:
          'Om Narayanaya Namah... Just as the night sky is calm and deep, so too was the heart of young Prahlada. Come, let us listen to the sacred story of Prahlada’s... unwavering faith.',
      },
      {
        id: 'prahlada-2',
        toneHint: 'middle',
        textBn:
          'প্রহ্লাদের পিতা ছিলেন অহংকারী রাজা হিরণ্যকশিপু, যিনি ভগবানের নাম সহ্য করতে পারতেন না। কিন্তু ছোট্ট প্রহ্লাদ কোনো ভয়ে নত হয়নি। নীরবে, বিনম্রভাবে সে প্রতিদিন জপ করত... ওঁ নমো নারায়ণায়।',
        translationEn:
          'Prahlada’s father was the proud king Hiranyakashipu, who could not bear the name of the Lord. Yet young Prahlada never yielded to fear. Quietly and humbly, he meditated each day... Om Namo Narayanaya.',
      },
      {
        id: 'prahlada-3',
        toneHint: 'moral',
        textBn:
          'মনে রেখো... যখন হৃদয় সত্য ও ধর্মের পথে স্থির থাকে, তখন ভগবান নিজেই তাঁর ভক্তকে রক্ষা করেন। অহংকার ক্ষণস্থায়ী, কিন্তু ভক্তি আর করুণা চিরন্তন। প্রহ্লাদের শান্ত প্রার্থনা শুনে নারায়ণ তাঁকে পরম আশ্রয়ে আগলে রাখলেন।',
        translationEn:
          'Remember... when the heart stands steady in truth and dharma, Bhagavan Himself shelters His devotee. Pride passes quickly, while devotion and mercy endure forever.',
      },
      {
        id: 'prahlada-4',
        toneHint: 'closing',
        textBn:
          'প্রণাম... ভগবানের স্মরণে মানুষের মন ভয়শূন্য হয়, আর শান্তি নেমে আসে অন্তরে। এই নীরব প্রশান্তি নিয়েই চোখ বন্ধ করো...',
        translationEn:
          'Pranam... in the remembrance of the Divine, the heart grows fearless and serene. Close your eyes in that quiet stillness...',
      },
    ],
  },
  {
    id: 'shabari-devotion-rama',
    number: '03',
    titleBn: 'শবরীর প্রতীক্ষা ও শ্রীরামের আশীর্বাদ',
    titleEn: 'Shabari’s Waiting and Sri Rama’s Grace',
    subtitle:
      'A tender reflection on patient devotion, pure service, and welcoming the Divine with humility.',
    theme: 'Patience & Grace',
    era: 'Ramayana Tradition',
    imageUrl: '/src/assets/images/story_courtyard_dawn_1795681515955.jpg',
    imageCaption: 'Plate III — Quiet stone courtyard, earthen vessel, and twilight leaves.',
    moralNoteEn:
      'Years of patient, humble service bloom into grace when offered with an undivided heart.',
    paragraphs: [
      {
        id: 'shabari-1',
        toneHint: 'opening',
        textBn:
          'ওঁ শ্রীরামায় নমঃ... অরণ্যের প্রান্তে একটি ছোট্ট কুটির, আর সেই কুটিরের সামনে পরিচ্ছন্ন উঠোন। চলো শুনি ভক্ত শবরীর... দীর্ঘ প্রতীক্ষা আর পবিত্র ভক্তির গল্প।',
        translationEn:
          'Om Sri Ramaya Namah... At the edge of the forest stood a modest hermitage with a neatly swept courtyard. Let us listen to the tale of Shabari’s... patient waiting and pure devotion.',
      },
      {
        id: 'shabari-2',
        toneHint: 'middle',
        textBn:
          'বহু বছর ধরে বৃদ্ধা শবরী প্রতিদিন ভোরবেলা কুটিরের পথ ঝাড়ু দিতেন, বনের মিষ্টি কুল সংগ্রহ করে রাখতেন... এই আশায়, যদি আজ ভগবান শ্রীরাম তাঁর আঙিনায় আসেন। তিনি কখনো ক্লান্ত হননি, কেবল শ্রীরামের নাম স্মরণ করে দিন কাটিয়েছেন।',
        translationEn:
          'For many years, elderly Shabari swept the forest path each dawn and gathered sweet wild berries... hoping that perhaps today Bhagavan Sri Rama might visit her courtyard. She never grew weary, spending her days in quiet remembrance.',
      },
      {
        id: 'shabari-3',
        toneHint: 'moral',
        textBn:
          'অবশেষে একদিন শ্রীরাম ও লক্ষ্মণ এসে পৌঁছালেন। শবরী আবেগে নত হয়ে প্রণাম করলেন, আর পরম যত্নে নিজের বেছে রাখা মিষ্টি ফল সামনে তুলে ধরলেন। ভগবান শ্রীরাম কোনো বিচার না করে... পরম স্নেহে শবরীর সেই ভক্তির ফল গ্রহণ করলেন।',
        translationEn:
          'At last, one day Sri Rama and Lakshmana arrived. Shabari bowed deeply in reverence and offered the sweet berries she had carefully chosen. With tender grace, Sri Rama accepted the fruit of her devotion.',
      },
      {
        id: 'shabari-4',
        toneHint: 'closing',
        textBn:
          'মনে রেখো... ভক্তির পথে কোনো তাড়াহুড়ো নেই, আন্তরিকতা থাকলে ভগবানের কৃপা ঠিকই ধরা দেয়। ওঁ শান্তি... শুভ রাত্রি...',
        translationEn:
          'Remember... on the path of devotion there is no haste; where sincerity lives, grace surely arrives. Om Shanti... peaceful night...',
      },
    ],
  },
];

export const CURATED_STORIES: FaithStory[] = RAW_STORIES.map((story) => ({
  ...story,
  srtText: paragraphsToSrt(story.paragraphs, 118),
}));
