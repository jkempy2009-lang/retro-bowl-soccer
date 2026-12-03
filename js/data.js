// Retro Prem — club data for the 2026-27 Premier League season.
// att / def are on the same 0-100 scale as player overall ratings.
// They blend squad quality with early-season (Aug-Dec 2026) form.
// kit: [shirt, shorts, socks/trim]   away: alternative shirt for colour clashes.
var CLUBS = [
  { id: "ARS", name: "Arsenal",          att: 87, def: 91, kit: ["#EF0107", "#FFFFFF", "#FFFFFF"], away: ["#F5E663", "#1A2A5A", "#1A2A5A"], ground: "Emirates Stadium",            fans: 80 },
  { id: "AVL", name: "Aston Villa",      att: 80, def: 78, kit: ["#7A1A44", "#FFFFFF", "#95BFE5"], away: ["#FFFFFF", "#7A1A44", "#7A1A44"], ground: "Villa Park",                  fans: 70 },
  { id: "BOU", name: "Bournemouth",      att: 78, def: 75, kit: ["#DA291C", "#000000", "#000000"], away: ["#FFFFFF", "#DA291C", "#FFFFFF"], ground: "Vitality Stadium",            fans: 65, stripes: "#000000" },
  { id: "BRE", name: "Brentford",        att: 77, def: 76, kit: ["#E30613", "#000000", "#E30613"], away: ["#1E2A4A", "#1E2A4A", "#FFFFFF"], ground: "Gtech Community Stadium",     fans: 62, stripes: "#FFFFFF" },
  { id: "BHA", name: "Brighton",         att: 80, def: 78, kit: ["#0057B8", "#FFFFFF", "#0057B8"], away: ["#F2C230", "#1A1A1A", "#F2C230"], ground: "Amex Stadium",                fans: 66, stripes: "#FFFFFF" },
  { id: "CHE", name: "Chelsea",          att: 86, def: 83, kit: ["#034694", "#034694", "#FFFFFF"], away: ["#F0E8D0", "#F0E8D0", "#034694"], ground: "Stamford Bridge",             fans: 72 },
  { id: "COV", name: "Coventry City",    att: 72, def: 70, kit: ["#59B4E6", "#FFFFFF", "#59B4E6"], away: ["#1A1A1A", "#1A1A1A", "#59B4E6"], ground: "Coventry Building Society Arena", fans: 70 },
  { id: "CRY", name: "Crystal Palace",   att: 74, def: 76, kit: ["#1B458F", "#1B458F", "#1B458F"], away: ["#FFFFFF", "#FFFFFF", "#C4122E"], ground: "Selhurst Park",               fans: 55, stripes: "#C4122E" },
  { id: "EVE", name: "Everton",          att: 74, def: 76, kit: ["#003399", "#FFFFFF", "#FFFFFF"], away: ["#2A2A2A", "#2A2A2A", "#E6B820"], ground: "Hill Dickinson Stadium",      fans: 66 },
  { id: "FUL", name: "Fulham",           att: 75, def: 74, kit: ["#FFFFFF", "#000000", "#FFFFFF"], away: ["#C8102E", "#C8102E", "#000000"], ground: "Craven Cottage",              fans: 60 },
  { id: "HUL", name: "Hull City",        att: 68, def: 68, kit: ["#F5A12D", "#000000", "#F5A12D"], away: ["#FFFFFF", "#FFFFFF", "#000000"], ground: "MKM Stadium",                 fans: 72, stripes: "#000000" },
  { id: "IPS", name: "Ipswich Town",     att: 70, def: 69, kit: ["#0044A9", "#FFFFFF", "#FFFFFF"], away: ["#D33A2C", "#D33A2C", "#D33A2C"], ground: "Portman Road",                fans: 70 },
  { id: "LEE", name: "Leeds United",     att: 75, def: 75, kit: ["#FFFFFF", "#FFFFFF", "#FFFFFF"], away: ["#1D428A", "#1D428A", "#FFCD00"], ground: "Elland Road",                 fans: 74 },
  { id: "LIV", name: "Liverpool",        att: 87, def: 81, kit: ["#C8102E", "#C8102E", "#C8102E"], away: ["#F2F2F2", "#F2F2F2", "#1A1A1A"], ground: "Anfield",                     fans: 82 },
  { id: "MCI", name: "Manchester City",  att: 89, def: 84, kit: ["#6CABDD", "#FFFFFF", "#6CABDD"], away: ["#1C2C5B", "#1C2C5B", "#1C2C5B"], ground: "Etihad Stadium",              fans: 75 },
  { id: "MUN", name: "Manchester Utd",   att: 79, def: 75, kit: ["#DA291C", "#FFFFFF", "#000000"], away: ["#FFFFFF", "#000000", "#FFFFFF"], ground: "Old Trafford",                fans: 60 },
  { id: "NEW", name: "Newcastle",        att: 80, def: 79, kit: ["#241F20", "#241F20", "#241F20"], away: ["#9CC8E8", "#FFFFFF", "#9CC8E8"], ground: "St James' Park",              fans: 74, stripes: "#FFFFFF" },
  { id: "NFO", name: "Nott'm Forest",    att: 74, def: 75, kit: ["#DD0000", "#FFFFFF", "#DD0000"], away: ["#FFFFFF", "#000000", "#FFFFFF"], ground: "City Ground",                 fans: 62 },
  { id: "SUN", name: "Sunderland",       att: 72, def: 75, kit: ["#EB172B", "#000000", "#000000"], away: ["#FFFFFF", "#FFFFFF", "#EB172B"], ground: "Stadium of Light",            fans: 76, stripes: "#FFFFFF" },
  { id: "TOT", name: "Tottenham",        att: 81, def: 77, kit: ["#FFFFFF", "#132257", "#FFFFFF"], away: ["#132257", "#132257", "#132257"], ground: "Tottenham Hotspur Stadium",   fans: 62 }
];

// Generic, invented name pools (players are fictional, as in the original genre).
var FIRST_NAMES = [
  "Jack","Harry","Leon","Mason","Kai","Theo","Ollie","Callum","Ryan","Lewis","Josh","Ben","Sam","Tom","Alfie","Archie","Reece","Jamal",
  "Mateo","Lucas","Hugo","Rafael","Bruno","Diego","Joao","Pedro","Rodrigo","Thiago","Nico","Marco","Luca","Matteo","Andrea","Enzo",
  "Kylian","Ousmane","Moussa","Ibrahim","Youssef","Karim","Amadou","Sadio","Kwame","Kofi","Victor","Samuel","Emeka","Tariq",
  "Erling","Mads","Rasmus","Viktor","Jonas","Lars","Florian","Niklas","Timo","Kevin","Joel","Milan","Dominik","Luka","Ivan","Dusan",
  "Takumi","Kaoru","Min-jae","Hwang","Ali","Hakan","Arda","Kenan","Santiago","Julian","Facundo","Alexis","Cristian","Nahuel","Gabriel","Vinicius"
];
var LAST_NAMES = [
  "Walker","Barnes","Hughes","Carter","Fletcher","Morgan","Bennett","Hartley","Doyle","Spencer","Whitaker","Ashworth","Pickering","Lowe",
  "Okafor","Mensah","Diallo","Traore","Kone","Camara","Adeyemi","Boateng","Ndiaye","Sarr","Bamba","Toure","Osei","Nwosu",
  "Silva","Santos","Costa","Ferreira","Moreira","Pereira","Alves","Rocha","Mendes","Lopes","Ramos","Herrera","Vargas","Romero",
  "Rossi","Bianchi","Conti","Ricci","Marino","Greco","Moretti","Dubois","Lambert","Girard","Fontaine","Mercier","Blanc",
  "Hansen","Larsen","Nielsen","Berg","Lindqvist","Eriksen","Kruger","Weber","Schulz","Hoffmann","Novak","Horvat","Kovac","Petrovic",
  "Yamada","Tanaka","Park","Kim","Yilmaz","Demir","Aydin","Castillo","Medina","Acosta","Pacheco","Ortiz","Navarro","Molina"
];

var PRESS_QUESTIONS = [
  { q: "Pundits say your back line looks shaky. Is defending a worry?",
    a: [ { t: "We'll tighten up. Hard work fixes it.", morale: 2, fans: 1 },
         { t: "Pundits don't pick my team.", morale: 4, fans: -2 },
         { t: "Honestly, yes. We need reinforcements.", morale: -3, fans: 2, cc: 2 } ] },
  { q: "Your star forward was spotted at a nightclub before the match. Comment?",
    a: [ { t: "Private life is private. Next question.", morale: 3, fans: -1 },
         { t: "He'll be fined. Standards matter.", morale: -2, fans: 3 },
         { t: "As long as he scores, I'm happy.", morale: 2, fans: 0, cc: 1 } ] },
  { q: "Supporters are singing your name. How does that feel?",
    a: [ { t: "It's all about the players, not me.", morale: 4, fans: 1 },
         { t: "Brilliant. We're building something.", morale: 1, fans: 4 } ] },
  { q: "The board wants a top-half finish. Can you deliver?",
    a: [ { t: "We aim higher than that.", morale: 3, fans: 3, risky: true },
         { t: "One game at a time.", morale: 1, fans: 0 },
         { t: "With more investment, sure.", morale: -1, fans: 1, cc: 2 } ] },
  { q: "Rumours say a rival club wants your captain. Will he stay?",
    a: [ { t: "He's going nowhere.", morale: 3, fans: 2 },
         { t: "Everyone has a price.", morale: -4, fans: -2, cc: 3 } ] },
  { q: "The referee had a shocker today. Your thoughts?",
    a: [ { t: "No comment — I'd only get fined.", morale: 1, fans: 0 },
         { t: "It was a disgrace and I'll say so.", morale: 4, fans: 3, cc: -1 },
         { t: "Referees have a hard job. Move on.", morale: -1, fans: -1, cc: 1 } ] },
  { q: "The kids from the academy look sharp. More minutes for them?",
    a: [ { t: "Absolutely. Youth is our future.", morale: 1, fans: 3 },
         { t: "They need to earn it in training.", morale: 2, fans: -1, cc: 1 } ] },
  { q: "Is the title race a realistic target this year?",
    a: [ { t: "Why not? Anything can happen.", morale: 3, fans: 2 },
         { t: "We just focus on the next match.", morale: 1, fans: 0, cc: 1 } ] }
];
