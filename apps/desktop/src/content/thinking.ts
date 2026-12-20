import { questions, type Banded, type Question, type Sequence } from "./types";

export const logic: Banded<Question> = {
  explorer: [],
  builder: questions("deduction", [
    [1, "All cats have whiskers. Tom is a cat. So Tom ...", "has whiskers", ["has wings", "is a dog"], "What do all cats have?", "If every cat has whiskers and Tom is a cat, Tom has them."],
    [1, "Which one does not belong?", "Carrot", ["Apple", "Mango", "Banana"], "Three of them are fruit.", "A carrot is a vegetable."],
    [1, "Which one does not belong?", "Table", ["Bus", "Train", "Bicycle"], "Three of them move people.", "A table is not transport."],
    [2, "Hand is to glove as foot is to ...", "shoe", ["hat", "ring"], "What covers a foot?", "A glove covers a hand; a shoe covers a foot."],
    [2, "Bird is to nest as bee is to ...", "hive", ["den", "web"], "Where do bees live?", "Each word is a creature and its home."],
    [2, "If today is Friday, what day is the day after tomorrow?", "Sunday", ["Saturday", "Monday"], "Tomorrow is Saturday.", "Friday, Saturday, then Sunday."],
    [3, "Ann is older than Bo. Bo is older than Cy. Who is youngest?", "Cy", ["Ann", "Bo"], "Put them in a line.", "Ann is older than Bo, who is older than Cy."],
    [3, "A box holds a red, a blue and a green ball. You take out red and green. Which is left?", "Blue", ["Red", "Green"], "Cross off what you took.", "Only blue has not been taken."],
  ]),
  innovator: questions("deduction", [
    [1, "All squares are rectangles. Which must be true?", "A square is a rectangle", ["Every rectangle is a square", "No square is a rectangle"], "The rule goes one way.", "All A are B does not mean all B are A."],
    [1, "If it rains, the ground gets wet. The ground is dry. So ...", "it has not rained on it", ["it is raining", "it will rain soon"], "What would rain have done?", "Rain would make it wet; it is not wet."],
    [2, "If it rains, the ground gets wet. The ground is wet. Did it rain?", "Not necessarily", ["Yes, definitely", "No, definitely not"], "What else can wet the ground?", "A hose could have wet it."],
    [2, "A farmer has 17 sheep. All but 9 run away. How many remain?", "9", ["8", "17"], "Read 'all but' carefully.", "All but 9 ran, so 9 stayed."],
    [2, "Pen is to write as knife is to ...", "cut", ["sharp", "kitchen"], "What is each used for?", "Each pair is a tool and its job."],
    [3, "Some painters are teachers. All teachers can read. Which must be true?", "Some painters can read", ["All painters can read", "No painters can read"], "Which painters do you know about?", "The painters who are teachers can read."],
    [3, "Three boxes are labelled 'Apples', 'Oranges' and 'Mixed'. Every label is wrong. You take one fruit from 'Mixed' and it is an apple. What is in that box?", "Only apples", ["Only oranges", "A mix"], "Its label is wrong, so it is not mixed.", "It cannot be mixed, and it has an apple, so it holds apples."],
    [3, "A race has Dee, Eli and Fay. Dee is not last. Eli finished just after Fay. Who won?", "Dee", ["Eli", "Fay"], "Keep Fay and Eli together.", "If Fay and Eli were 1st and 2nd, Dee would be last. So they were 2nd and 3rd, and Dee won."],
  ]),
};

/** A program with exactly one faulty line; `answer` is that line. */
export const bugs: Banded<Question> = {
  explorer: [],
  builder: questions("debugging", [
    [1, "Goal: brush teeth. Which step is wrong?", "3. Brush with a shoe", ["1. Pick up the brush", "2. Add toothpaste", "4. Rinse"], "What do you brush with?", "You brush with the toothbrush, not a shoe."],
    [1, "Goal: make juice. Which step is wrong?", "2. Put the orange in your pocket", ["1. Wash the orange", "3. Squeeze it", "4. Pour into a cup"], "What happens after washing?", "The orange should be cut, not pocketed."],
    [2, "Goal: count 1 to 4. Which line is wrong?", "3. say 5", ["1. say 1", "2. say 2", "4. say 4"], "What comes after 2?", "Line 3 should say 3."],
    [2, "Goal: draw a square. Which line is wrong?", "3. repeat 5 times:", ["1. pen down", "2. size = 50", "4. forward size, turn 90°"], "How many sides has a square?", "A square needs 4 repeats."],
    [3, "Goal: add 2 and 3. Which line is wrong?", "3. total = a - b", ["1. a = 2", "2. b = 3", "4. show total"], "Check the sign.", "Adding needs a plus sign."],
    [3, "Goal: greet 3 friends. Which line is wrong?", "3. count = count - 1", ["1. count = 0", "2. while count < 3:", "4. wave"], "Should the count go up or down?", "Counting down never reaches 3, so the loop never stops."],
  ]),
  innovator: questions("debugging", [
    [1, "Goal: print 1 to 5. Which line is wrong?", "2. while n < 5:", ["1. n = 1", "3. print(n)", "4. n = n + 1"], "Is 5 included?", "It should be n <= 5, or 5 is never printed."],
    [1, "Goal: find the bigger number. Which line is wrong?", "2. if a < b:", ["1. a = 8, b = 3", "3. print(a)", "4. else: print(b)"], "Which way does the sign point?", "The test should be a > b before printing a."],
    [2, "Goal: sum a list. Which line is wrong?", "3. total = item", ["1. total = 0", "2. for item in list:", "4. print(total)"], "Is the old total kept?", "It should be total = total + item."],
    [2, "Goal: is n even? Which line is wrong?", "2. if n % 2 == 1:", ["1. n = 10", "3. print('even')", "4. else: print('odd')"], "What is the remainder for even numbers?", "Even numbers leave remainder 0."],
    [3, "Goal: average of 4 scores. Which line is wrong?", "3. average = total / 3", ["1. scores = [6, 8, 7, 9]", "2. total = sum(scores)", "4. print(average)"], "How many scores are there?", "Divide by 4, the number of scores."],
    [3, "Goal: count down from 3. Which line is wrong?", "4. n = n + 1", ["1. n = 3", "2. while n > 0:", "3. print(n)"], "Does n ever reach 0?", "n must get smaller: n = n - 1."],
  ]),
};

const steps = (tier: number, question: string, list: string[], why: string): Sequence => ({
  tier, topic: "debugging", question, steps: list, hint: "Which step must happen before the others?", why,
});

export const programs: Banded<Sequence> = {
  explorer: [],
  builder: [
    steps(1, "Fix the program: plant a seed", ["Dig a hole", "Drop in the seed", "Cover with soil", "Water it"], "The hole comes before the seed."),
    steps(2, "Fix the program: cross the road safely", ["Stop at the kerb", "Look both ways", "Wait for a gap", "Walk across"], "Stop and look before you walk."),
  ],
  innovator: [
    steps(2, "Fix the program: double a number", ["ask for n", "result = n * 2", "show result"], "You need n before using it."),
    steps(3, "Fix the program: total up to 10", ["total = 0, i = 1", "while i <= 10:", "  total = total + i", "  i = i + 1", "print(total)"], "Set up, loop, add, step, then print."),
  ],
};

export const paintPrompts: Banded<[number, string]> = {
  explorer: [[1, "Draw a happy sun"], [1, "Make a garden with stamps"], [2, "Draw your family"], [2, "Paint a rainbow"], [3, "Draw an animal you like"]],
  builder: [[1, "Design a new flag for your room"], [1, "Draw a treasure map"], [2, "Invent a creature and its home"], [2, "Draw a city of the future"], [3, "Tell a story in one picture"]],
  innovator: [[1, "Design a poster about saving water"], [1, "Sketch an invention that helps people"], [2, "Draw a symmetrical pattern"], [2, "Design a game character of your own"], [3, "Show a feeling using only colours and shapes"]],
};
