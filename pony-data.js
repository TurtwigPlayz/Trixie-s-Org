const ponies = [
  {
    id: "fluttershy",
    name: "Fluttershy",
    shortName: "Fluttershy",
    image: "assets/Fluttershy.png",
    status: "Active",
    glow: "rgba(237, 221, 47, .47)",
    class: "Vote Defense",
    active: {
      name: "The Stare",
      description: "Fluttershy exerts absolute quiet dominance over a contestant of her choice her target is completely frozen in fear their passive is disabled, they cannot use their active and they cannot vote this episode.",
      activation: "Private Confessional",
      useTiming: "Before Challenge Begins",
      uses: 4,
      reload: 5,
    },
    passive: {
      name: "Quiet Kindness",
      description: "If Fluttershy does not send a single message in the public channels for the entire episode (she may only speak in her confessionals or private alliances), the votes cast against her at the ceremony will be halved."
    },
    seasons: [
      { season: 1, player: "Celeste", placement: "10th" },
      { season: 2, player: "Badger", placement: "Still in" }
    ]
  },
  {
    id: "pinkie-pie",
    name: "Pinkie Pie",
    shortName: "Pinkie Pie",
    image: "assets/Pinkie.png",
    status: "Active",
    glow: "rgba(255, 81, 182, .25)",
    class: "Challenge Attack/Info Seeker",
    active: {
      name: "Party Organizer",
      description: "Pinkie Pie invites up to 3 players to a chaotic party for the current episode. None of the invited players — including Pinkie — can vote for each other. Because of Pinkie Pie, however, they're partying so hard that all of her invitees receive a 20% Challenge Debuff.",
      activation: "Season Announcements",
      useTiming: "Anytime During the Challenge",
      uses: 4,
      reload: 4
    },
    passive: {
      name: "Pinkie Sense",
      description: "Pinkie Pie's tail twitches! If Pinkie Pie has 3 or more votes currently cast against her, she receives a private warning from the hosts 10 minutes before the ceremony starts."
    },
    seasons: [
      { season: 1, player: "Izzie", placement: "2nd" },
      { season: 2, player: "YBK", placement: "18th" }
    ]
  },
  {
    id: "sweetie-belle",
    name: "Sweetie Belle",
    shortName: "Sweetie Belle",
    image: "assets/Sweetie Belle.png",
    status: "Eliminated",
    glow: "rgba(207, 137, 240, 0.82)",
    class: "Curser",
    active: {
      name: "Squeaky Voice",
      description: "Sweetie Belle hits a high note so high it cracks glass she targets one player and locks them out of using any active abilities for the rest of the episode. If the target had already declared an active, it is canceled and refunded",
      activation: "Any",
      useTiming: "Any",
      uses: 4,
      reload: 3
    },
    passive: {
      name: "Dictionary Devotion",
      description: "Sweetie Belle values proper execution If she submits her challenge entry within the first 10 minutes of it opening, she receives a permanent 5% Challenge Boost (Caps at 25%)."
    },
    seasons: [
      { season: 1, player: "Colette", placement: "8th" },
      { season: 2, player: "Squidy", placement: "19th" }
    ]
  },
   {
    id: "cheerilee",
    name: "Cheerilee",
    shortName: "Cheerilee",
    image: "assets/Cheerilee.png",
    status: "Not In Season",
    glow: "rgba(128, 31, 105, 0.82)",
    class: "Curser",
    active: {
      name: "Star Pupils",
      description: "At the start of the season (Episode 1 or 2), Cheerilee must select 3 contestants to be her “Star Pupils” If she does not choose, they will be randomized by the hosts. During the season, Cheerilee can activate one of two lesson plans : Plan A (The Challenge) :Cheerilee and her 3 Star Pupils all receive a 25% Challenge Boost and full ability immunity during the challenge Plan B (The Ceremony) : Cheerilee and her 3 Star Pupils all receive 1 Vote Shield and full ability immunity during the ceremony.",
      activation: "Any",
      useTiming: " Start Of The Season - Start Of Episode (Plan A) / Before Ceremony (Plan B)",
      uses: 5,
      reload: 4
    },
    passive: {
      name: "Graduation Success",
      description: "Cheerilee takes great pride in her classroom for every one of her 3 chosen Star Pupils that gets eliminated from the game, Cheerilee learns from the experience and permanently wins a 10% Challenge Boost and 1 permanent Vote Shield for the rest of the season"
    },
    seasons: [
      { season: 1, player: "Dawny", placement: "11th" }    
    ]
  }
];
