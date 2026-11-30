import { AdventCandleId } from "./types";

export interface AdventCandleMeta {
  id: AdventCandleId;
  weekNumber: 1 | 2 | 3 | 4 | 5;
  theme: string;
  traditionalName: string;
  subtitle: string;
  colorKind: "purple" | "rose" | "christ";
  waxGradient: [string, string, string];
  badgeColor: string;
  liturgyCall: string;
  liturgyResponse: string;
  keyVerseRef: string;
  keyVerseQuote: string;
}

export interface AdventWordGem {
  word: string;
  transliteration: string;
  language: "Hebrew" | "Greek";
  strongs: string;
  gloss: string;
  insight: string;
}

export interface AdventDayTemplate {
  id: string;
  candleId: AdventCandleId;
  title: string;
  scriptureRef: string;
  keyVerseText: string;
  reflection: string;
  prayer: string;
  walkStep: string;
  wordGem: AdventWordGem;
  isCandleLightingDay?: boolean;
  isChristmasEve?: boolean;
  isChristmasDay?: boolean;
}

export interface ScheduledAdventDay extends AdventDayTemplate {
  dayNumber: number; // 1..N across the season
  dateIso: string; // YYYY-MM-DD
  dateLabel: string; // e.g. "Sun, Nov 29"
  isToday: boolean;
  isPast: boolean;
}

export const ADVENT_CANDLES: AdventCandleMeta[] = [
  {
    id: "hope",
    weekNumber: 1,
    theme: "Hope",
    traditionalName: "The Prophet's Candle",
    subtitle: "Watching & waiting for the promised Light",
    colorKind: "purple",
    waxGradient: ["#8B5CF6", "#6D28D9", "#4C1D95"],
    badgeColor: "#8B5CF6",
    liturgyCall:
      "We light this first candle as a sign of expectant hope — trusting that every promise God spoke through the prophets finds its Yes and Amen in Jesus.",
    liturgyResponse:
      "Come, Lord Jesus, be a lamp to our feet and shine Your living hope into every dark place.",
    keyVerseRef: "Isaiah 9:2",
    keyVerseQuote:
      "The people walking in darkness have seen a great light; on those living in the land of deep darkness a light has dawned.",
  },
  {
    id: "peace",
    weekNumber: 2,
    theme: "Peace",
    traditionalName: "The Bethlehem Candle",
    subtitle: "Preparing room for the Prince of Peace",
    colorKind: "purple",
    waxGradient: ["#7C3AED", "#5B21B6", "#3B0764"],
    badgeColor: "#7C3AED",
    liturgyCall:
      "We light the second candle remembering the quiet town of Bethlehem and welcoming Jesus, our Prince of Peace, to rule in our hearts and homes.",
    liturgyResponse:
      "Lord of Peace, quiet our hurried hearts and make straight a highway for Your presence today.",
    keyVerseRef: "Isaiah 9:6",
    keyVerseQuote:
      "For to us a child is born, to us a son is given… and He will be called Wonderful Counselor, Mighty God, Everlasting Father, Prince of Peace.",
  },
  {
    id: "joy",
    weekNumber: 3,
    theme: "Joy",
    traditionalName: "The Shepherd's Candle (Gaudete)",
    subtitle: "Good news of great joy for all people",
    colorKind: "rose",
    waxGradient: ["#F472B6", "#DB2777", "#9D174D"],
    badgeColor: "#EC4899",
    liturgyCall:
      "We light the rose candle of Joy alongside the shepherds in the fields — rejoicing that God's salvation is good news offered freely to all people.",
    liturgyResponse:
      "My soul magnifies the Lord, and my spirit rejoices in God my Savior!",
    keyVerseRef: "Luke 2:10",
    keyVerseQuote:
      "Do not be afraid. I bring you good news that will cause great joy for all the people.",
  },
  {
    id: "love",
    weekNumber: 4,
    theme: "Love",
    traditionalName: "The Angel's Candle",
    subtitle: "God's redeeming love drawing near as Immanuel",
    colorKind: "purple",
    waxGradient: ["#9333EA", "#6B21A8", "#4A044E"],
    badgeColor: "#9333EA",
    liturgyCall:
      "We light the fourth candle in awe of the Father's love — that God did not stay distant, but sent His one and only Son so whoever believes in Him shall have eternal life.",
    liturgyResponse:
      "Immanuel, God with us, fill us with Your Holy Spirit that we may walk in Your love.",
    keyVerseRef: "1 John 4:9",
    keyVerseQuote:
      "This is how God showed His love among us: He sent His one and only Son into the world that we might live through Him.",
  },
  {
    id: "christ",
    weekNumber: 5,
    theme: "Christ the Light",
    traditionalName: "The Christ Candle",
    subtitle: "The Word became flesh and dwelt among us",
    colorKind: "christ",
    waxGradient: ["#FFFDF7", "#FDE68A", "#D97706"],
    badgeColor: "#F59E0B",
    liturgyCall:
      "On Christmas Day we light the center Christ Candle: the true Light that gives light to everyone has come into the world, and the darkness has not overcome it!",
    liturgyResponse:
      "Glory to God in the highest! Jesus, Light of the World, reign in us today and forevermore. Amen.",
    keyVerseRef: "John 1:14",
    keyVerseQuote:
      "The Word became flesh and made His dwelling among us. We have seen His glory, the glory of the one and only Son, who came from the Father, full of grace and truth.",
  },
];

// Week 1: HOPE (7 days — Sun..Sat)
const WEEK_1_DAYS: AdventDayTemplate[] = [
  {
    id: "w1-d1",
    candleId: "hope",
    isCandleLightingDay: true,
    title: "A Great Light in the Darkness",
    scriptureRef: "Isaiah 9:1-7",
    keyVerseText:
      "The people walking in darkness have seen a great light; on those living in the land of deep darkness a light has dawned.",
    reflection:
      "Advent begins with honesty about the dark — weary hearts, unfinished prayers, and a world aching for redemption. Isaiah spoke into a season of national gloom not with wishful optimism, but with a promise anchored in God's covenant faithfulness: Light Himself was coming to walk our road.",
    prayer:
      "Lord Jesus, as I light the first candle of Hope, shine Your promised light onto my path today and awaken fresh trust in Your Word.",
    walkStep:
      "Pause for one quiet minute tonight with a single candle or dim lamp lit, naming one area where you are trusting Jesus to bring light.",
    wordGem: {
      word: "אוֹר",
      transliteration: "ʾôr",
      language: "Hebrew",
      strongs: "H216",
      gloss: "Light, daybreak, illumination",
      insight:
        "From Genesis 1:3 onward, ʾôr pictures God's life-giving presence breaking through chaos and shadow.",
    },
  },
  {
    id: "w1-d2",
    candleId: "hope",
    title: "The First Promise in Eden",
    scriptureRef: "Genesis 3:8-15",
    keyVerseText:
      "He will crush your head, and you will strike his heel.",
    reflection:
      "Even on the darkest afternoon in human history, God refused to abandon His creation. Before Adam and Eve left the garden, the Lord whispered the proto-gospel — a coming Seed of the woman who would absorb the serpent's strike in order to crush evil forever.",
    prayer:
      "Father of mercy, thank You that grace had the first word after our fall and will have the final word at Christ's return.",
    walkStep:
      "When you notice brokenness around you today, answer discouragement with thankfulness that Christ has already secured the victory.",
    wordGem: {
      word: "זֶרַע",
      transliteration: "zeraʿ",
      language: "Hebrew",
      strongs: "H2233",
      gloss: "Seed, offspring, promised descendant",
      insight:
        "Paul points back to this singular 'Seed' (Galatians 3:16) as culminating personally in Jesus the Messiah.",
    },
  },
  {
    id: "w1-d3",
    candleId: "hope",
    title: "A Shoot From Jesse's Stump",
    scriptureRef: "Isaiah 11:1-10",
    keyVerseText:
      "A shoot will come up from the stump of Jesse; from his roots a Branch will bear fruit. The Spirit of the Lord will rest on Him.",
    reflection:
      "A felled tree stump looks like the end of a story, yet God specializes in bringing green life out of apparent dead ends. Notice how Isaiah describes the Messiah: anointed and empowered by the Holy Spirit with wisdom, understanding, counsel, might, and delight in the fear of the Lord.",
    prayer:
      "Holy Spirit, just as You rested upon Jesus without measure, breathe fresh life into every dry or seemingly cut-back place in my life.",
    walkStep:
      "Pray specifically for one situation that feels like a 'stump,' entrusting it to the God who brings forth new shoots.",
    wordGem: {
      word: "נֵצֶר",
      transliteration: "nēṣer",
      language: "Hebrew",
      strongs: "H5342",
      gloss: "Green shoot, living branch",
      insight:
        "A tender sprout rising from buried roots — echoed even in Jesus growing up in humble Nazareth.",
    },
  },
  {
    id: "w1-d4",
    candleId: "hope",
    title: "Blessing for Every Family on Earth",
    scriptureRef: "Genesis 12:1-4",
    keyVerseText:
      "All peoples on earth will be blessed through you.",
    reflection:
      "From the very beginning of Israel's story, God's redemptive heart reached to every nation, tribe, and home. Advent reminds us that God's grace was never meant for an exclusive few; in Christ, the blessing promised to Abraham is thrown wide open to all who believe.",
    prayer:
      "Faithful God, give me Abraham's responsive faith to step out at Your word and carry Your blessing to the people around me.",
    walkStep:
      "Send a brief word of encouragement or prayer to someone outside your usual circle today.",
    wordGem: {
      word: "בָּרַךְ",
      transliteration: "bārak",
      language: "Hebrew",
      strongs: "H1288",
      gloss: "To bless, kneel, enrich with God's favor",
      insight:
        "Repeated five times in Genesis 12:2-3, underscoring God's overflowing desire to restore what sin fractured.",
    },
  },
  {
    id: "w1-d5",
    candleId: "hope",
    title: "The Throne That Never Ends",
    scriptureRef: "2 Samuel 7:12-16",
    keyVerseText:
      "Your house and your kingdom will endure forever before Me; your throne will be established forever.",
    reflection:
      "Human leaders rise and falter, leaving us hungry for a King whose justice and kindness never corrupt. God promised David an eternal throne — fulfilled when Gabriel announced to Mary that her Son would reign over Jacob's house forever.",
    prayer:
      "King Jesus, I gladly bow my plans, worries, and loyalties before Your unshakable throne today.",
    walkStep:
      "Hand over one anxious headline or future worry to Jesus' sovereign kingship in prayer.",
    wordGem: {
      word: "עוֹלָם",
      transliteration: "ʿôlām",
      language: "Hebrew",
      strongs: "H5769",
      gloss: "Forever, everlasting age, enduring",
      insight:
        "Points beyond temporary earthly dynasties to a Kingdom that time and death cannot erode.",
    },
  },
  {
    id: "w1-d6",
    candleId: "hope",
    title: "Waiting With Expectant Strength",
    scriptureRef: "Isaiah 40:28-31",
    keyVerseText:
      "But those who hope in the Lord will renew their strength.",
    reflection:
      "Biblical waiting is never passive resignation; it is active, braided-together trust in the everlasting Creator who neither faints nor grows weary. When our own strength runs thin in December's busyness, God exchanges our exhaustion for His sustaining power.",
    prayer:
      "Everlasting Lord, weave my weak strength into Yours today as I wait expectantly on You.",
    walkStep:
      "Take three slow breaths before your busiest task today and whisper, 'Lord, my hope is in You.'",
    wordGem: {
      word: "קָוָה",
      transliteration: "qāwâ",
      language: "Hebrew",
      strongs: "H6960",
      gloss: "To wait expectantly, bind together like a cord",
      insight:
        "Pictures weak strands twisted around a mighty rope so they take on its unbreakable strength.",
    },
  },
  {
    id: "w1-d7",
    candleId: "hope",
    title: "The Righteous Sun Rising With Healing",
    scriptureRef: "Malachi 4:1-3",
    keyVerseText:
      "But for you who revere My name, the sun of righteousness will rise with healing in its rays.",
    reflection:
      "Malachi closes the Old Testament standing on tiptoe looking east before dawn. Four hundred quiet years followed, yet God was silently arranging every road, language, and lineage for the morning Christ stepped into our world bringing forgiveness and wholeness.",
    prayer:
      "Risen Savior, rise with healing warmth over wounded hearts, bodies, and relationships we lift to You tonight.",
    walkStep:
      "Pray in faith for someone needing physical, emotional, or spiritual healing this Advent week.",
    wordGem: {
      word: "מַרְפֵּא",
      transliteration: "marpēʾ",
      language: "Hebrew",
      strongs: "H4832",
      gloss: "Healing, restoration, cure, health",
      insight:
        "Describes holistic restoration — mending what is bruised in spirit, body, and community under Messiah's wings.",
    },
  },
];

// Week 2: PEACE (7 days — Sun..Sat)
const WEEK_2_DAYS: AdventDayTemplate[] = [
  {
    id: "w2-d1",
    candleId: "peace",
    isCandleLightingDay: true,
    title: "Comfort, Comfort My People",
    scriptureRef: "Isaiah 40:1-5",
    keyVerseText:
      "A voice of one calling: 'In the wilderness prepare the way for the Lord; make straight in the desert a highway for our God.'",
    reflection:
      "As we light the second candle — the Candle of Peace — God speaks tender comfort into wilderness places. Notice that we do not climb our way up to God; rather, we clear away clutter and pride as God Himself comes down the highway into our desert.",
    prayer:
      "Prince of Peace, level every obstacle of pride or distraction in me and make room for Your presence this week.",
    walkStep:
      "Clear one small pocket of noise today — ten minutes without screens — to sit quietly with Scripture.",
    wordGem: {
      word: "נָחַם",
      transliteration: "nāḥam",
      language: "Hebrew",
      strongs: "H5162",
      gloss: "To comfort deeply, breathe alongside, console",
      insight:
        "Doubled in Isaiah 40:1 ('Comfort, comfort') to convey the tender urgency of God's heart toward weary exiles.",
    },
  },
  {
    id: "w2-d2",
    candleId: "peace",
    title: "Small Bethlehem, Eternal Shepherd",
    scriptureRef: "Micah 5:2-5",
    keyVerseText:
      "He will stand and shepherd His flock in the strength of the Lord… And He will be our peace.",
    reflection:
      "God bypassed imperial palaces and chose tiny Bethlehem Ephrathah ('House of Bread') to welcome the Bread of Life. Notice Micah doesn't merely say the Messiah brings peace as a commodity — 'He Himself will be our peace.'",
    prayer:
      "Good Shepherd, thank You that my peace doesn't depend on calm circumstances, because You Yourself are my peace.",
    walkStep:
      "Thank God today for one humble, overlooked 'Bethlehem' moment where His faithfulness met you.",
    wordGem: {
      word: "שָׁלוֹם",
      transliteration: "šālôm",
      language: "Hebrew",
      strongs: "H7965",
      gloss: "Peace, wholeness, flourishing harmony",
      insight:
        "Far richer than the absence of conflict — šālôm means nothing broken, nothing missing in right relationship with God.",
    },
  },
  {
    id: "w2-d3",
    candleId: "peace",
    title: "Zechariah's Silence & God's Timing",
    scriptureRef: "Luke 1:5-20",
    keyVerseText:
      "Do not be afraid, Zechariah; your prayer has been heard.",
    reflection:
      "Zechariah and Elizabeth walked blamelessly with God while carrying decades of unanswered longing. When Gabriel declared 'your prayer has been heard,' he was likely answering prayers the elderly priest had stopped praying years ago. Delays in God's calendar are never denials of His love.",
    prayer:
      "Lord, teach me to trust Your timing even in seasons when heaven feels quiet.",
    walkStep:
      "Bring one long-standing prayer back to the Father today with renewed trust.",
    wordGem: {
      word: "δέησις",
      transliteration: "deēsis",
      language: "Greek",
      strongs: "G1162",
      gloss: "Heartfelt petition, specific earnest prayer",
      insight:
        "Used in Luke 1:13 — heaven keeps a faithful record of every sincere cry whispered in secret.",
    },
  },
  {
    id: "w2-d4",
    candleId: "peace",
    title: "Preparing Hearts to Receive the Lord",
    scriptureRef: "Luke 3:2-6",
    keyVerseText:
      "Prepare the way for the Lord, make straight paths for Him… And all people will see God's salvation.",
    reflection:
      "John the Baptist preached repentance not as dreary shame, but as joyful housecleaning before the King arrives! Turning back to God clears away bitterness, duplicity, and self-reliance so our hearts are wide open to receive Christ's grace.",
    prayer:
      "Merciful Father, search my heart gently today; turn me away from anything that dulls my love for Jesus.",
    walkStep:
      "Quickly ask forgiveness — from God or from another person — for any sharp word or lingering grudge today.",
    wordGem: {
      word: "μετάνοια",
      transliteration: "metanoia",
      language: "Greek",
      strongs: "G3341",
      gloss: "Repentance — a Spirit-wrought change of mind and direction",
      insight:
        "Not mere regret, but turning around to face the Light and walk a brand-new road by God's enabling grace.",
    },
  },
  {
    id: "w2-d5",
    candleId: "peace",
    title: "Sunrise From on High",
    scriptureRef: "Luke 1:67-79",
    keyVerseText:
      "Because of the tender mercy of our God, by which the rising sun will come to us from heaven… to guide our feet into the path of peace.",
    reflection:
      "Filled with the Holy Spirit, Zechariah burst out in prophecy after nine months of silence! Look at his words: God's tender, visceral mercy visits us like dawn breaking over lost travelers, guiding our stumbling feet onto the path of peace.",
    prayer:
      "Tender God, thank You for visiting us in mercy and guiding my steps onto Your path of peace today.",
    walkStep:
      "Be an instrument of gentle peace in a tense conversation or crowded errand today.",
    wordGem: {
      word: "ἀνατολή",
      transliteration: "anatolē",
      language: "Greek",
      strongs: "G395",
      gloss: "Rising dawn, dayspring, sprouting branch",
      insight:
        "Beautifully bridges both images of the Messiah: the green Branch (Jeremiah 23:5) and the rising Dawn (Luke 1:78).",
    },
  },
  {
    id: "w2-d6",
    candleId: "peace",
    title: "Perfect Peace for a Steadfast Mind",
    scriptureRef: "Isaiah 26:3-4",
    keyVerseText:
      "You will keep in perfect peace those whose minds are steadfast, because they trust in You.",
    reflection:
      "In Hebrew, Isaiah literally writes 'shalom, shalom' — doubled peace! That deep quietness isn't achieved by emptying our minds, but by resting our attention steadily upon the Rock Eternal.",
    prayer:
      "Rock of Ages, anchor my wandering thoughts in Your faithfulness today.",
    walkStep:
      "Write Isaiah 26:3 on a note or highlight it in the Lamp Reader to revisit whenever anxiety knocks.",
    wordGem: {
      word: "סָמַךְ",
      transliteration: "sāmak",
      language: "Hebrew",
      strongs: "H5564",
      gloss: "Leaned upon, braced, supported firmly",
      insight:
        "Describes resting your full weight on a solid pillar — trusting God to hold what you cannot carry alone.",
    },
  },
  {
    id: "w2-d7",
    candleId: "peace",
    title: "Christ's Own Peace Left With Us",
    scriptureRef: "John 14:25-27",
    keyVerseText:
      "Peace I leave with you; My peace I give you. I do not give to you as the world gives.",
    reflection:
      "The world's peace is fragile — it lasts only until the next unexpected bill, diagnosis, or conflict. Jesus bequeaths His very own peace to us through the indwelling Comforter, the Holy Spirit, steadying troubled hearts from the inside out.",
    prayer:
      "Holy Spirit, Comforter and Counselor, guard my heart and home in Jesus' unshakable peace tonight.",
    walkStep:
      "End this second week of Advent by thanking God aloud for three ways He has steadied you recently.",
    wordGem: {
      word: "εἰρήνη",
      transliteration: "eirēnē",
      language: "Greek",
      strongs: "G1515",
      gloss: "Peace, reconciliation, quiet rest of soul",
      insight:
        "First secured vertically with God through the cross (Romans 5:1), then experienced inwardly in daily life.",
    },
  },
];

// Week 3: JOY (7 days — Sun..Sat)
const WEEK_3_DAYS: AdventDayTemplate[] = [
  {
    id: "w3-d1",
    candleId: "joy",
    isCandleLightingDay: true,
    title: "The Rose Candle: Rejoice in the Lord!",
    scriptureRef: "Isaiah 35:1-10",
    keyVerseText:
      "The desert and the parched land will be glad; the wilderness will rejoice and blossom.",
    reflection:
      "Halfway through Advent, the deep purple of waiting brightens into the rose candle of Gaudete ('Rejoice!') Sunday. Isaiah envisions parched deserts bursting into crocus blossoms, blind eyes opening, and the ransomed of the Lord returning with everlasting joy.",
    prayer:
      "God of joy, awaken gladness in me today — not shallow cheer, but deep rejoicing in Your saving presence.",
    walkStep:
      "Light the third candle and sing or listen to one beloved Advent or Christmas hymn with your whole heart.",
    wordGem: {
      word: "גִּיל",
      transliteration: "gîl",
      language: "Hebrew",
      strongs: "H1523",
      gloss: "To spin around with joy, exult, rejoice aloud",
      insight:
        "Vibrant, irrepressible gladness when long-awaited deliverance finally comes into view.",
    },
  },
  {
    id: "w3-d2",
    candleId: "joy",
    title: "Favored by Grace: Gabriel Visits Mary",
    scriptureRef: "Luke 1:26-38",
    keyVerseText:
      "For no word from God will ever fail. 'I am the Lord's servant,' Mary answered. 'May your word to me be fulfilled.'",
    reflection:
      "God sent Gabriel not to Jerusalem's elite, but to a young peasant girl in Galilee. Mary's humble, courageous 'May your word to me be fulfilled' models genuine Spirit-responsive faith — trusting the Holy Spirit to accomplish what is humanly impossible.",
    prayer:
      "Lord, give me Mary's open-handed yes: 'I am Your servant; let Your Word be fulfilled in me.'",
    walkStep:
      "Offer God your willing 'yes' today in one small act of obedience you've been hesitating over.",
    wordGem: {
      word: "χαριτόω",
      transliteration: "charitoō",
      language: "Greek",
      strongs: "G5487",
      gloss: "Graced, freely favored by God's kindness",
      insight:
        "Used only twice in the NT: of Mary in Luke 1:28, and of every believer in Christ in Ephesians 1:6!",
    },
  },
  {
    id: "w3-d3",
    candleId: "joy",
    title: "Spirit-Filled Fellowship: Mary & Elizabeth",
    scriptureRef: "Luke 1:39-45",
    keyVerseText:
      "When Elizabeth heard Mary's greeting, the baby leaped in her womb, and Elizabeth was filled with the Holy Spirit.",
    reflection:
      "Notice how central the Holy Spirit is in Luke's nativity account! The moment Mary stepped through Elizabeth's doorway carrying the unborn Savior, unborn John leaped for joy and Elizabeth was filled with the Spirit — blessing Mary's faith and magnifying Jesus.",
    prayer:
      "Holy Spirit, fill our conversations and friendships with contagious joy centered on Jesus.",
    walkStep:
      "Call, text, or visit a friend or family member solely to affirm how you see God at work in them.",
    wordGem: {
      word: "ἀγαλλίασις",
      transliteration: "agalliasis",
      language: "Greek",
      strongs: "G20",
      gloss: "Exuberant, leaping gladness",
      insight:
        "Captures radiant, overflowing joy sparked directly by the nearness of Christ and the Holy Spirit.",
    },
  },
  {
    id: "w3-d4",
    candleId: "joy",
    title: "Mary's Song: The Magnificat",
    scriptureRef: "Luke 1:46-55",
    keyVerseText:
      "My soul glorifies the Lord and my spirit rejoices in God my Savior.",
    reflection:
      "Mary's song is saturated with Old Testament Scripture — showing a young woman who had hidden God's Word deeply in her heart. She celebrates a Savior who lifts the humble, fills the hungry with good things, and remembers His mercy from generation to generation.",
    prayer:
      "God my Savior, enlarge my view of Your greatness today until worry shrinks and worship rises.",
    walkStep:
      "Read Luke 1:46-55 aloud slowly, letting Mary's words become your own prayer of praise.",
    wordGem: {
      word: "μεγαλύνω",
      transliteration: "megalynō",
      language: "Greek",
      strongs: "G3170",
      gloss: "To magnify, declare great, enlarge in praise",
      insight:
        "Like a telescope rather than a microscope — it doesn't make a small thing look big, it brings a vast God clearly into view!",
    },
  },
  {
    id: "w3-d5",
    candleId: "joy",
    title: "The Lord Is Near — Rejoice Always",
    scriptureRef: "Philippians 4:4-7",
    keyVerseText:
      "Rejoice in the Lord always. I will say it again: Rejoice! … The Lord is near.",
    reflection:
      "Paul wrote 'Rejoice!' with chains on his wrists because Christian joy is anchored 'in the Lord,' never in easy circumstances. Notice the Advent truth right in verse 5: 'The Lord is near' — both present beside you right now and returning soon!",
    prayer:
      "Near and faithful Lord, trade my anxious thoughts for thankful prayer and Your guarding peace today.",
    walkStep:
      "Whenever a worry surfaces today, immediately turn it into a short prayer coupled with one thank-You.",
    wordGem: {
      word: "ἐπιεικής",
      transliteration: "epieikēs",
      language: "Greek",
      strongs: "G1933",
      gloss: "Gentle graciousness, big-hearted kindness",
      insight:
        "Because the Lord is near, we don't have to grasp harshly — we can afford to be gentle with everyone.",
    },
  },
  {
    id: "w3-d6",
    candleId: "joy",
    title: "Good News for All the People",
    scriptureRef: "Luke 2:8-14",
    keyVerseText:
      "Do not be afraid. I bring you good news that will cause great joy for all the people. Today in the town of David a Savior has been born to you.",
    reflection:
      "The first birth announcement went to night-shift shepherds on the margins of society — dramatic proof that the Gospel is 'for all the people,' excluding no one! Heaven's glory broke open the night sky because a Savior had been born 'to you.'",
    prayer:
      "Savior of the world, thank You that Your grace reaches every shepherd, seeker, and prodigal — including me.",
    walkStep:
      "Show warm, unhurried kindness today to someone working behind a counter, delivery route, or service desk.",
    wordGem: {
      word: "εὐαγγελίζω",
      transliteration: "euangelizō",
      language: "Greek",
      strongs: "G2097",
      gloss: "To announce glad tidings, preach the Good News",
      insight:
        "Gives us the word 'evangelize' — announcing royal victory and rescue that changes everything.",
    },
  },
  {
    id: "w3-d7",
    candleId: "joy",
    title: "God Singing Over You With Joy",
    scriptureRef: "Zephaniah 3:14-17",
    keyVerseText:
      "The Lord your God is with you, the Mighty Warrior who saves. He will take great delight in you… He will rejoice over you with singing.",
    reflection:
      "We often think of ourselves singing to God at Christmas, yet Zephaniah unveils an astonishing truth: our redeeming God delights in His redeemed children and rejoices over us with loud singing! Let His delight quiet any shame or striving.",
    prayer:
      "Abba Father, help me rest in the wonder that in Christ You delight in me and quiet me with Your love.",
    walkStep:
      "Sit quietly for two minutes receiving God's love without trying to earn or perform a single thing.",
    wordGem: {
      word: "רִנָּה",
      transliteration: "rinnâ",
      language: "Hebrew",
      strongs: "H7440",
      gloss: "Ringing cry of joy, jubilant song",
      insight:
        "Pictures the Father Himself singing a triumphant melody of love over those He rescues.",
    },
  },
];

// Week 4: LOVE (flexible up to 6 weekday steps + Christmas Eve always right before Dec 25!)
const WEEK_4_WEEKDAYS: AdventDayTemplate[] = [
  {
    id: "w4-d1",
    candleId: "love",
    isCandleLightingDay: true,
    title: "Immanuel: God With Us",
    scriptureRef: "Matthew 1:18-25",
    keyVerseText:
      "The virgin will conceive and give birth to a son, and they will call Him Immanuel (which means 'God with us').",
    reflection:
      "As we light the fourth candle — the Candle of Love — Matthew gives us twin names that sum up the entire Gospel: 'Jesus' (the Lord saves us from our sins) and 'Immanuel' (God Himself is with us). Love didn't send a messenger; Love came in person.",
    prayer:
      "Jesus, my Savior and Immanuel, thank You for stepping into our humanity so we are never alone again.",
    walkStep:
      "Practice attentive 'with-ness' today — put away your phone and give someone your undivided presence.",
    wordGem: {
      word: "עִמָּנוּ אֵל",
      transliteration: "ʿImmānû ʾĒl",
      language: "Hebrew",
      strongs: "H6005",
      gloss: "With us is God",
      insight:
        "Bookends Matthew's entire Gospel: 'God with us' at Jesus' birth (1:23) and 'I am with you always' at the end (28:20).",
    },
  },
  {
    id: "w4-d2",
    candleId: "love",
    title: "For God So Loved the World",
    scriptureRef: "John 3:16-17",
    keyVerseText:
      "For God so loved the world that He gave His one and only Son, that whoever believes in Him shall not perish but have eternal life.",
    reflection:
      "The manger and the cross were born from the same eternal heartbeat: God's self-giving love for the whole world. Notice the wide-open invitation 'whoever believes in Him' — no soul you meet this week is beyond the reach of the Father's saving love.",
    prayer:
      "Loving Father, thank You for giving Your Son for all of us; keep my heart tender toward those who don't yet know You.",
    walkStep:
      "Pray by name today for one friend or relative to experience the saving love of Jesus this Christmas.",
    wordGem: {
      word: "ἀγαπάω",
      transliteration: "agapaō",
      language: "Greek",
      strongs: "G25",
      gloss: "To love self-sacrificially and steadfastly",
      insight:
        "Measured not by sentiment, but by costly giving ('so loved… that He gave').",
    },
  },
  {
    id: "w4-d3",
    candleId: "love",
    title: "The Humility of the Incarnation",
    scriptureRef: "Philippians 2:5-11",
    keyVerseText:
      "Who, being in very nature God, did not consider equality with God something to be used to His own advantage; rather, He made Himself nothing.",
    reflection:
      "Without ceasing for a moment to be fully God, the eternal Son stepped down from heaven's throne into a feeding trough and ultimately to a Roman cross. True spiritual greatness always looks like Jesus' downward-bending servant love.",
    prayer:
      "Humble King, shape my attitude to match Yours — quick to serve and slow to seek spotlight.",
    walkStep:
      "Quietly do one helpful task at home or work today without mentioning it to anyone.",
    wordGem: {
      word: "κενόω",
      transliteration: "kenoō",
      language: "Greek",
      strongs: "G2758",
      gloss: "To pour out, lay aside privilege",
      insight:
        "Christ didn't subtract His deity; He poured Himself out by adding true human servanthood.",
    },
  },
  {
    id: "w4-d4",
    candleId: "love",
    title: "The Kindness of God Appeared",
    scriptureRef: "Titus 3:4-7",
    keyVerseText:
      "But when the kindness and love of God our Savior appeared, He saved us, not because of righteous things we had done, but because of His mercy.",
    reflection:
      "Salvation is never a reward for tidy religious performance. God's kindness broke into history like sunrise, washing us clean and renewing us through the Holy Spirit poured out generously through Jesus Christ our Savior.",
    prayer:
      "God my Savior, thank You for saving me wholly by mercy and renewing me daily by Your Holy Spirit.",
    walkStep:
      "Extend unexpected grace to someone who frustrates you today, remembering how freely God forgave us.",
    wordGem: {
      word: "χρηστότης",
      transliteration: "chrēstotēs",
      language: "Greek",
      strongs: "G5544",
      gloss: "Warm, approachable goodness and kindness",
      insight:
        "The gentle, welcoming heart of God made visible in the face of Jesus.",
    },
  },
  {
    id: "w4-d5",
    candleId: "love",
    title: "Love Made Visible Among Us",
    scriptureRef: "1 John 4:7-12",
    keyVerseText:
      "Dear friends, since God so loved us, we also ought to love one another.",
    reflection:
      "John draws a straight line from Bethlehem and Calvary into our living rooms: the invisible God becomes visible in our neighborhoods whenever His Spirit-filled people love one another practically, forgivingly, and generously.",
    prayer:
      "Father of love, let Your love be made complete in us so others sense Your warmth in our homes.",
    walkStep:
      "Reach out to someone who may feel lonely or grieving during the holidays with a warm note or invitation.",
    wordGem: {
      word: "φανερόω",
      transliteration: "phaneroō",
      language: "Greek",
      strongs: "G5319",
      gloss: "To manifest openly, make unmistakably visible",
      insight:
        "God didn't merely tell us He loved us from afar — He manifested His love in flesh and blood.",
    },
  },
  {
    id: "w4-d6",
    candleId: "love",
    title: "Wise Worshipers Seeking the King",
    scriptureRef: "Matthew 2:1-12",
    keyVerseText:
      "When they saw the star, they were overjoyed… they bowed down and worshiped Him. Then they opened their treasures.",
    reflection:
      "Gentile Magi traveled hundreds of miles guided by light until they knelt before a young Child — foreshadowing every nation worshiping Jesus. Notice the order: first they bowed in adoration, and out of worship their treasures opened joyfully.",
    prayer:
      "Lord Jesus, keep my heart seeking You above every lesser gift of this season.",
    walkStep:
      "Offer Jesus the 'firstfruits' of your attention tomorrow morning before opening gifts or messages.",
    wordGem: {
      word: "προσκυνέω",
      transliteration: "proskyneō",
      language: "Greek",
      strongs: "G4352",
      gloss: "To bow down in reverent adoration and worship",
      insight:
        "Reserved strictly for God — Matthew shows from chapter 2 that this Child is worthy of divine worship.",
    },
  },
];

const CHRISTMAS_EVE_TEMPLATE: AdventDayTemplate = {
  id: "w4-eve",
  candleId: "love",
  isChristmasEve: true,
  title: "Christmas Eve: Wrapped in Cloths, Lying in a Manger",
  scriptureRef: "Luke 2:1-7",
  keyVerseText:
    "She wrapped Him in cloths and placed Him in a manger, because there was no guest room available for them.",
  reflection:
    "Tonight all the centuries of prophecy hush around an ordinary stone feeding trough in Bethlehem. The Creator of galaxies arrived small enough to hold, accessible to poor shepherds and weary travelers alike — inviting every heart to make room for Him tonight.",
  prayer:
    "Lord Jesus, on this holy night there is room for You in my heart and home. Come dwell richly within us.",
  walkStep:
    "Gather by candlelight tonight and read Luke 2:1-20 aloud before Christmas morning dawns.",
  wordGem: {
    word: "φάτνη",
    transliteration: "phatnē",
    language: "Greek",
    strongs: "G5336",
    gloss: "Feeding trough, manger",
    insight:
      "Repeated three times in Luke 2 as the unmistakable sign of Messiah's astonishing, welcoming humility.",
  },
};

const CHRISTMAS_DAY_TEMPLATE: AdventDayTemplate = {
  id: "christ-day",
  candleId: "christ",
  isCandleLightingDay: true,
  isChristmasDay: true,
  title: "Christmas Day: The Word Became Flesh!",
  scriptureRef: "John 1:1-14",
  keyVerseText:
    "In Him was life, and that life was the light of all mankind. The light shines in the darkness, and the darkness has not overcome it… The Word became flesh and made His dwelling among us.",
  reflection:
    "Light the center Christ Candle! Hope, Peace, Joy, and Love all meet in a Person: the eternal Word who spoke creation into being pitched His tent in human flesh, full of grace and truth. Because Jesus has come — and is coming again — darkness will never have the final word.",
  prayer:
    "Glory to You, Lord Jesus Christ! Light of the World, Word made flesh, we worship You with joyful, grateful hearts today and forever. Amen!",
  walkStep:
    "Light all five candles on the Advent Wreath and celebrate Christ's birth with praise, gratitude, and generosity!",
  wordGem: {
    word: "Λόγος",
    transliteration: "Logos",
    language: "Greek",
    strongs: "G3056",
    gloss: "The Eternal Word, self-expression of God",
    insight:
      "John 1:14 ('made His dwelling' — eskēnōsen) literally means God 'tabernacled' right in our midst in Jesus!",
  },
};

/** Every day id the Advent path can use in any year (for server-side validation). */
export const ADVENT_ALL_DAY_IDS: readonly string[] = [
  ...WEEK_1_DAYS,
  ...WEEK_2_DAYS,
  ...WEEK_3_DAYS,
  ...WEEK_4_WEEKDAYS,
  CHRISTMAS_EVE_TEMPLATE,
  CHRISTMAS_DAY_TEMPLATE,
].map((d) => d.id);

export const ADVENT_CANDLE_IDS: readonly AdventCandleId[] = [
  "hope",
  "peace",
  "joy",
  "love",
  "christ",
];

/**
 * True from Nov 15 through Jan 6 (Epiphany): the window when Advent is promoted
 * on Home. Outside it, Advent still lives under Plans as a preview.
 */
export function isAdventSeason(now = new Date()): boolean {
  const m = now.getMonth();
  const d = now.getDate();
  if (m === 10) return d >= 15;
  if (m === 11) return true;
  if (m === 0) return d <= 6;
  return false;
}

export function toLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Computes the First Sunday of Advent for a given year (4th Sunday before Dec 25,
 * which always falls between Nov 27 and Dec 3 inclusive).
 */
export function getFirstSundayOfAdvent(year: number): Date {
  const christmas = new Date(year, 11, 25, 12, 0, 0);
  const dow = christmas.getDay(); // 0 = Sun .. 6 = Sat
  // Days from 4th Sunday of Advent to Dec 25: if Dec 25 is Sunday (0), 4th Sunday is Dec 18 (7 days prior)
  const daysBackToFourthSunday = dow === 0 ? 7 : dow;
  const firstSundayOffset = daysBackToFourthSunday + 21;
  const start = new Date(year, 11, 25 - firstSundayOffset, 12, 0, 0);
  return start;
}

/**
 * Determines which Advent season year to display based on the user's current local date
 * (from mid-November through early January, shows that season's Advent; earlier in the year, previews upcoming Advent).
 */
export function resolveActiveAdventYear(now = new Date()): number {
  const month = now.getMonth(); // 0-indexed
  const day = now.getDate();
  if (month === 0 && day <= 10) {
    return now.getFullYear() - 1;
  }
  return now.getFullYear();
}

/**
 * Builds the exact day-by-day walking path from the First Sunday of Advent through Christmas Day (Dec 25),
 * aligning every Sunday candle lighting, weekday step, Christmas Eve (Dec 24), and Christmas Day (Dec 25)
 * to the real calendar!
 */
export function buildAdventSchedule(
  year: number,
  now = new Date()
): ScheduledAdventDay[] {
  const start = getFirstSundayOfAdvent(year);
  const christmas = new Date(year, 11, 25, 12, 0, 0);
  const totalDays =
    Math.round((christmas.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) +
    1;

  // Weeks 1-3 are always 7 days each (21 days); Week 4 spans from 4th Sunday through Dec 24 (1..7 days), then Dec 25
  const week4TotalDays = Math.max(1, totalDays - 22);
  // When Christmas falls on a Monday, the 4th Sunday IS Christmas Eve: keep the
  // Luke 2 Christmas Eve reading and light the Love candle on it.
  const week4Slice: AdventDayTemplate[] =
    week4TotalDays === 1
      ? [
          {
            ...CHRISTMAS_EVE_TEMPLATE,
            isCandleLightingDay: true,
          },
        ]
      : [
          ...WEEK_4_WEEKDAYS.slice(0, week4TotalDays - 1),
          CHRISTMAS_EVE_TEMPLATE,
        ];

  const orderedTemplates: AdventDayTemplate[] = [
    ...WEEK_1_DAYS,
    ...WEEK_2_DAYS,
    ...WEEK_3_DAYS,
    ...week4Slice,
    CHRISTMAS_DAY_TEMPLATE,
  ];

  const todayIso = toLocalIsoDate(now);

  return orderedTemplates.map((tpl, idx) => {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + idx, 12, 0, 0);
    const iso = toLocalIsoDate(d);
    const dateLabel = d.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
    return {
      ...tpl,
      dayNumber: idx + 1,
      dateIso: iso,
      dateLabel,
      isToday: iso === todayIso,
      isPast: iso < todayIso,
    };
  });
}
