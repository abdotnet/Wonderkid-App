import { questions, type Banded, type Question, type Sequence } from "./types";

/** [country, capital, continent, tier] */
export const countries: [string, string, string, number][] = [
  ["Nigeria", "Abuja", "Africa", 1], ["Ghana", "Accra", "Africa", 1], ["Egypt", "Cairo", "Africa", 1],
  ["France", "Paris", "Europe", 1], ["China", "Beijing", "Asia", 1], ["Japan", "Tokyo", "Asia", 1],
  ["Kenya", "Nairobi", "Africa", 2], ["Italy", "Rome", "Europe", 2], ["Spain", "Madrid", "Europe", 2],
  ["India", "New Delhi", "Asia", 2], ["Canada", "Ottawa", "North America", 2], ["Mexico", "Mexico City", "North America", 2],
  ["United Kingdom", "London", "Europe", 1], ["Germany", "Berlin", "Europe", 2], ["Peru", "Lima", "South America", 2],
  ["Argentina", "Buenos Aires", "South America", 3], ["Australia", "Canberra", "Oceania", 3],
  ["Brazil", "Brasília", "South America", 3], ["Senegal", "Dakar", "Africa", 3], ["Ethiopia", "Addis Ababa", "Africa", 3],
  ["New Zealand", "Wellington", "Oceania", 3], ["Morocco", "Rabat", "Africa", 3], ["Thailand", "Bangkok", "Asia", 3],
  ["Norway", "Oslo", "Europe", 3],
];

export const geographySequences: Banded<Sequence> = {
  explorer: [],
  builder: [
    { tier: 2, topic: "geography", question: "Order from smallest to largest", steps: ["Street", "City", "Country", "Continent"], hint: "A city has many streets.", why: "Streets make up cities, cities sit in countries, countries sit on continents." },
  ],
  innovator: [
    { tier: 3, topic: "geography", question: "Order the oceans from largest to smallest", steps: ["Pacific", "Atlantic", "Indian", "Southern", "Arctic"], hint: "The Pacific is the biggest.", why: "By area: Pacific, Atlantic, Indian, Southern, Arctic." },
  ],
};

export const quiz: Banded<Question> = {
  explorer: [
    ...questions("colours", [
      [1, "What colour is a ripe banana? 🍌", "Yellow", ["Blue", "Purple"], "Like the Sun in drawings.", "Ripe bananas are yellow."],
      [1, "What colour is grass?", "Green", ["Red", "Pink"], "Look at a field.", "Grass is green."],
      [2, "Red and yellow paint make ...", "Orange", ["Green", "Blue"], "It is also a fruit.", "Red mixed with yellow makes orange."],
      [3, "Blue and yellow paint make ...", "Green", ["Orange", "Brown"], "The colour of leaves.", "Blue mixed with yellow makes green."],
    ]),
    ...questions("shapes", [
      [1, "Which shape has no corners?", "Circle ⚪", ["Square ⬜", "Triangle 🔺"], "It is round.", "A circle is one smooth curve."],
      [2, "How many sides has a triangle?", "3", ["4", "5"], "Tri means three.", "A triangle has three sides."],
      [2, "How many sides has a square?", "4", ["3", "6"], "Count the edges of a box face.", "A square has four equal sides."],
      [3, "A ball is shaped like a ...", "Sphere", ["Cube", "Cone"], "It rolls every way.", "A ball is a sphere."],
    ]),
  ],
  builder: questions("general-knowledge", [
    [1, "How many days are in a week?", "7", ["5", "10"], "Monday to Sunday.", "There are seven days in a week."],
    [1, "Which instrument has black and white keys?", "Piano", ["Drum", "Flute"], "You press the keys.", "A piano has black and white keys."],
    [1, "Which animal is called the king of the jungle?", "Lion", ["Giraffe", "Rabbit"], "It roars.", "The lion has that nickname, though it mostly lives on grassland."],
    [2, "How many months are in a year?", "12", ["10", "14"], "January to December.", "A year has twelve months."],
    [2, "Which sport uses a racket and a shuttlecock?", "Badminton", ["Football", "Swimming"], "It is played over a net.", "Badminton is played with a shuttlecock."],
    [2, "Who writes books?", "An author", ["A pilot", "A chef"], "Look at a book cover.", "The writer of a book is its author."],
    [3, "How many days are in a leap year?", "366", ["365", "364"], "February gets one extra.", "A leap year adds 29 February."],
    [3, "Which direction does the Sun rise from?", "East", ["West", "North"], "Opposite to where it sets.", "The Sun rises in the east."],
  ]),
  innovator: questions("general-knowledge", [
    [1, "How many continents are usually counted?", "7", ["5", "9"], "Count Antarctica too.", "Africa, Antarctica, Asia, Europe, North America, Oceania and South America."],
    [1, "Which is the longest side of a right-angled triangle?", "Hypotenuse", ["Base", "Height"], "It is opposite the right angle.", "The hypotenuse faces the right angle."],
    [2, "How many years are in a century?", "100", ["10", "1000"], "Cent means hundred.", "A century is one hundred years."],
    [2, "Which Roman numeral means 50?", "L", ["C", "V"], "C is 100.", "L stands for 50."],
    [2, "What is a book of maps called?", "An atlas", ["A thesaurus", "An almanac"], "Named after a figure who held up the sky.", "An atlas is a collection of maps."],
    [3, "Which is the longest river in Africa?", "The Nile", ["The Niger", "The Congo"], "It flows north to the sea.", "The Nile is longer than the Congo and the Niger."],
    [3, "What does a palindrome do?", "Reads the same both ways", ["Rhymes with itself", "Has no vowels"], "Think of the word LEVEL.", "A palindrome reads the same forwards and backwards."],
    [3, "Which number system do computers use internally?", "Binary", ["Decimal", "Roman"], "Only two digits.", "Computers store information as 0s and 1s."],
  ]),
};
