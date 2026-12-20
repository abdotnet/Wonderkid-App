import { questions, type Banded, type Question, type Sequence, type Sorting } from "./types";

export const science: Banded<Question> = {
  explorer: questions("science", [
    [1, "Which one is alive?", "A tree 🌳", ["A rock 🪨", "A spoon 🥄"], "Which one grows?", "A tree grows and needs water, so it is alive."],
    [1, "What do we see with?", "Eyes 👀", ["Ears 👂", "Nose 👃"], "Close them and it goes dark.", "Our eyes let us see."],
    [1, "What gives us light in the day?", "The Sun ☀️", ["The Moon 🌙", "A fish 🐟"], "It is very bright and warm.", "The Sun lights the day."],
    [2, "What do plants need to grow?", "Water and light", ["Sweets", "Toys"], "Think of a garden.", "Plants need water and sunlight."],
    [2, "Ice is frozen ...", "Water", ["Sand", "Milk powder"], "What does ice turn into when it melts?", "Ice is water that has become very cold."],
    [2, "Which one can float?", "A leaf 🍃", ["A stone 🪨", "A key 🔑"], "Which is very light?", "A leaf is light and floats on water."],
    [3, "What do we breathe?", "Air", ["Water", "Sand"], "It is all around us.", "We breathe air."],
    [3, "Which sense uses your nose?", "Smell", ["Taste", "Touch"], "Think of flowers 🌸", "We smell with our noses."],
  ]),
  builder: questions("science", [
    [1, "What pulls things down to the ground?", "Gravity", ["Magnetism", "Wind"], "It keeps your feet on the floor.", "Gravity pulls objects towards the Earth."],
    [1, "Water boiling turns into ...", "Steam (water vapour)", ["Ice", "Smoke"], "Watch a hot kettle.", "Heating water turns it into a gas."],
    [1, "Which part of a plant takes in water?", "Roots", ["Flowers", "Fruit"], "They are under the soil.", "Roots absorb water from the soil."],
    [2, "Which material does a magnet attract?", "Iron", ["Wood", "Glass"], "It is a metal.", "Magnets attract iron."],
    [2, "Which organ pumps blood?", "Heart", ["Lung", "Stomach"], "You can feel it beat.", "The heart pumps blood around the body."],
    [2, "What causes a shadow?", "Something blocking light", ["Something making light", "Cold air"], "Stand in the sun and look behind you.", "A shadow forms where light is blocked."],
    [3, "How long does the Earth take to go around the Sun?", "About one year", ["About one day", "About one month"], "Think of birthdays.", "One orbit takes about 365 days."],
    [3, "What is the process of liquid turning into gas?", "Evaporation", ["Condensation", "Freezing"], "Puddles disappear on sunny days.", "Evaporation turns liquid into gas."],
  ]),
  innovator: questions("science", [
    [1, "What gas do plants take in to make food?", "Carbon dioxide", ["Oxygen", "Helium"], "We breathe it out.", "Plants use carbon dioxide, water and light."],
    [1, "What is the smallest unit of a living thing?", "Cell", ["Organ", "Tissue"], "You need a microscope.", "All living things are made of cells."],
    [1, "Which form of energy does a battery store?", "Chemical", ["Sound", "Light"], "Reactions happen inside it.", "Batteries store chemical energy and release it as electricity."],
    [2, "Which part of a cell holds its genetic instructions?", "Nucleus", ["Membrane", "Cytoplasm"], "It acts as the control centre.", "DNA is kept in the nucleus."],
    [2, "Sound cannot travel through ...", "A vacuum", ["Water", "Steel"], "It needs particles to vibrate.", "With no particles, nothing can carry the vibration."],
    [2, "What is the chemical symbol for water?", "H₂O", ["CO₂", "O₂"], "Two hydrogen and one oxygen.", "A water molecule has two hydrogen atoms and one oxygen atom."],
    [3, "What type of change is rusting?", "A chemical change", ["A physical change", "No change"], "Is a new substance made?", "Rust is a new substance formed from iron, water and oxygen."],
    [3, "In a series circuit, adding more bulbs makes each bulb ...", "Dimmer", ["Brighter", "Unchanged"], "The bulbs share the voltage.", "Each bulb gets a smaller share of the voltage."],
  ]),
};

const sorting = (tier: number, question: string, bins: string[], items: [string, number][], hint: string, why: string): Sorting => ({
  tier, topic: "science", question, bins, items, hint, why,
});

export const scienceSorting: Banded<Sorting> = {
  explorer: [
    sorting(1, "Sort: alive or not alive?", ["Alive", "Not alive"], [["🐶", 0], ["🪨", 1], ["🌳", 0], ["🚗", 1]], "Living things grow.", "Dogs and trees grow; rocks and cars do not."),
    sorting(2, "Sort: hot or cold?", ["Hot", "Cold"], [["🔥", 0], ["🧊", 1], ["☀️", 0], ["⛄", 1]], "Which would melt ice?", "Fire and the Sun are hot; ice and snow are cold."),
  ],
  builder: [
    sorting(1, "Sort: solid, liquid or gas?", ["Solid", "Liquid", "Gas"], [["Brick", 0], ["Juice", 1], ["Steam", 2], ["Coin", 0], ["Milk", 1], ["Air", 2]], "Can you pour it? Can you hold it?", "Solids keep their shape, liquids flow, gases spread out."),
    sorting(2, "Which will a magnet attract?", ["Attracted", "Not attracted"], [["Iron nail", 0], ["Plastic cup", 1], ["Steel clip", 0], ["Wooden spoon", 1]], "Think about iron.", "Iron and steel are magnetic; wood and plastic are not."),
  ],
  innovator: [
    sorting(2, "Sort the energy sources", ["Renewable", "Non-renewable"], [["Solar", 0], ["Coal", 1], ["Wind", 0], ["Oil", 1], ["Hydroelectric", 0], ["Natural gas", 1]], "Can it run out?", "Coal, oil and gas take millions of years to form."),
    sorting(3, "Physical or chemical change?", ["Physical", "Chemical"], [["Melting ice", 0], ["Burning paper", 1], ["Cutting wood", 0], ["Baking a cake", 1], ["Dissolving salt", 0], ["Rusting iron", 1]], "Is a new substance made?", "Chemical changes make new substances."),
  ],
};

/** [picture, name, group, diet, home, young] */
export const animals: [string, string, string, string, string, string][] = [
  ["🐶", "Dog", "Mammal", "Omnivore", "Homes", "Puppy"], ["🐱", "Cat", "Mammal", "Carnivore", "Homes", "Kitten"],
  ["🐄", "Cow", "Mammal", "Herbivore", "Farm", "Calf"], ["🐑", "Sheep", "Mammal", "Herbivore", "Farm", "Lamb"],
  ["🐐", "Goat", "Mammal", "Herbivore", "Farm", "Kid"], ["🦁", "Lion", "Mammal", "Carnivore", "Grassland", "Cub"],
  ["🐘", "Elephant", "Mammal", "Herbivore", "Grassland", "Calf"], ["🐎", "Horse", "Mammal", "Herbivore", "Farm", "Foal"],
  ["🐋", "Whale", "Mammal", "Carnivore", "Ocean", "Calf"], ["🦌", "Deer", "Mammal", "Herbivore", "Forest", "Fawn"],
  ["🐔", "Chicken", "Bird", "Omnivore", "Farm", "Chick"], ["🦆", "Duck", "Bird", "Omnivore", "Pond", "Duckling"],
  ["🦉", "Owl", "Bird", "Carnivore", "Forest", "Owlet"], ["🦅", "Eagle", "Bird", "Carnivore", "Mountains", "Eaglet"],
  ["🐧", "Penguin", "Bird", "Carnivore", "Polar ice", "Chick"], ["🐸", "Frog", "Amphibian", "Carnivore", "Pond", "Tadpole"],
  ["🐢", "Turtle", "Reptile", "Omnivore", "Pond", "Hatchling"], ["🐊", "Crocodile", "Reptile", "Carnivore", "River", "Hatchling"],
  ["🐍", "Snake", "Reptile", "Carnivore", "Grassland", "Snakelet"], ["🦈", "Shark", "Fish", "Carnivore", "Ocean", "Pup"],
  ["🐟", "Salmon", "Fish", "Carnivore", "River", "Fry"], ["🐝", "Bee", "Insect", "Herbivore", "Hive", "Larva"],
  ["🦋", "Butterfly", "Insect", "Herbivore", "Garden", "Caterpillar"], ["🐜", "Ant", "Insect", "Omnivore", "Nest", "Larva"],
];

/** Ordered outwards from the Sun. */
export const planets = ["Mercury", "Venus", "Earth", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune"];

export const space: Banded<Question> = {
  explorer: [],
  builder: questions("space", [
    [1, "Which planet do we live on?", "Earth", ["Mars", "Venus"], "It is mostly covered in water.", "We live on Earth."],
    [1, "What is at the centre of our solar system?", "The Sun", ["The Earth", "The Moon"], "Everything orbits it.", "The planets orbit the Sun."],
    [1, "What travels around the Earth?", "The Moon", ["The Sun", "Mars"], "You see it at night.", "The Moon orbits the Earth."],
    [2, "Which planet is known as the red planet?", "Mars", ["Venus", "Neptune"], "Its soil is rusty.", "Iron oxide makes Mars look red."],
    [2, "Which planet has large, bright rings?", "Saturn", ["Mercury", "Earth"], "It is the sixth planet.", "Saturn's rings are made of ice and rock."],
    [2, "Who travels into space?", "An astronaut", ["A diver", "A miner"], "They wear a spacesuit.", "Astronauts are trained to work in space."],
    [3, "Which is the largest planet?", "Jupiter", ["Saturn", "Earth"], "It has a great red spot.", "Jupiter is larger than all the other planets."],
    [3, "The Sun is a ...", "Star", ["Planet", "Comet"], "It makes its own light.", "The Sun is our nearest star."],
  ]),
  innovator: questions("space", [
    [1, "What causes day and night?", "The Earth spinning", ["The Moon passing", "The Sun switching off"], "Think of a turning globe.", "As Earth rotates, places turn towards and away from the Sun."],
    [1, "What galaxy are we in?", "The Milky Way", ["Andromeda", "Triangulum"], "Named after a drink.", "Our solar system is in the Milky Way."],
    [2, "Which planet is closest to the Sun?", "Mercury", ["Venus", "Mars"], "It is also the smallest.", "Mercury has the innermost orbit."],
    [2, "Which planet is the hottest?", "Venus", ["Mercury", "Mars"], "Its thick clouds trap heat.", "Venus's thick atmosphere traps heat, making it hotter than Mercury."],
    [2, "What is a light-year a measure of?", "Distance", ["Time", "Brightness"], "How far light goes.", "It is the distance light travels in one year."],
    [3, "What mainly causes the seasons?", "The tilt of the Earth's axis", ["Changing distance to the Sun", "The Moon's phases"], "Why are north and south opposite?", "The tilt changes how directly sunlight strikes each half."],
    [3, "Why does the Moon show phases?", "We see different amounts of its sunlit half", ["The Earth's shadow covers it", "It changes shape"], "Half of it is always lit.", "As it orbits, our view of the lit half changes."],
    [3, "Which lies mostly between Mars and Jupiter?", "The asteroid belt", ["Saturn's rings", "The Kuiper belt"], "Lots of space rocks.", "Most asteroids orbit between Mars and Jupiter."],
  ]),
};

const sequence = (tier: number, topic: string, question: string, steps: string[], hint: string, why: string): Sequence => ({
  tier, topic, question, steps, hint, why,
});

export const spaceSequences: Banded<Sequence> = {
  explorer: [],
  builder: [
    sequence(1, "space", "Order from smallest to largest", ["Moon", "Earth", "Sun"], "The Sun is enormous.", "The Moon is smaller than Earth, and the Sun is far bigger than both."),
    sequence(2, "space", "Put a rocket launch in order", ["Fill the fuel tanks", "Count down", "Lift off", "Reach orbit"], "You need fuel first.", "Fuel, countdown, lift-off, then orbit."),
  ],
  innovator: [
    sequence(2, "space", "Order these from the Sun outwards", ["Mercury", "Venus", "Earth", "Mars"], "Earth is third.", "The inner planets in order are Mercury, Venus, Earth, Mars."),
    sequence(3, "space", "Order the outer planets from the Sun", ["Jupiter", "Saturn", "Uranus", "Neptune"], "The biggest comes first.", "Jupiter, Saturn, Uranus, then Neptune."),
  ],
};

export const lifeCycles: Banded<Sequence> = {
  explorer: [
    sequence(1, "animals", "How does a chick grow?", ["🥚", "🐣", "🐔"], "It starts in an egg.", "Egg, hatching chick, then hen."),
    sequence(2, "animals", "How does a plant grow?", ["🌰", "🌱", "🌳"], "It starts as a seed.", "Seed, sprout, then tree."),
  ],
  builder: [
    sequence(2, "animals", "Order the butterfly life cycle", ["Egg", "Caterpillar", "Chrysalis", "Butterfly"], "It crawls before it flies.", "Butterflies change shape completely as they grow."),
    sequence(2, "animals", "Order the frog life cycle", ["Frogspawn", "Tadpole", "Froglet", "Frog"], "Legs come later.", "Frogs hatch in water and grow legs as they mature."),
  ],
  innovator: [
    sequence(2, "animals", "Order this food chain, starting with the producer", ["Grass", "Grasshopper", "Frog", "Snake", "Eagle"], "Plants make their own food.", "Energy passes from the producer up to the top predator."),
    sequence(3, "science", "Order the water cycle, starting at the sea", ["Evaporation", "Condensation", "Precipitation", "Collection"], "Water rises first.", "Water evaporates, forms clouds, falls and collects again."),
  ],
};
