// The built-in path: works without Claude. test/unit/learn.test.mjs proves every one can be solved.
// Each `call` and `expected` is a JavaScript expression; `logs(fn)` and `throws(fn)` are there to help.

const c = (id, difficulty, title, topic, parts) => ({ id, difficulty, title, topic, ...parts });

export const PATH = [
  {
    id: 'first-steps', title: 'First steps', blurb: 'Functions, text and numbers',
    challenges: [
      c('say-hello', 'easy', 'Say hello', 'template strings', {
        brief: 'Your editor would like to greet people by name.\n\nFinish `greet` so it **returns** a greeting: `greet("Ada")` gives `"Hello, Ada!"`.',
        starter: 'function greet(name) {\n  return "Hello!";\n}\n\nconsole.log(greet("Ada"));\n',
        solution: 'function greet(name) {\n  return `Hello, ${name}!`;\n}\n',
        tests: [
          { name: 'Greets Ada', call: 'greet("Ada")', expected: '"Hello, Ada!"' },
          { name: 'Greets someone else', call: 'greet("Grace")', expected: '"Hello, Grace!"' },
          { name: 'Keeps spaces in a name', call: 'greet("Mary Jane")', expected: '"Hello, Mary Jane!"' },
        ],
        hints: ['Right now every name gets the same answer. Where does `name` need to show up?', 'Text in backticks can hold a value: `` `I am ${age}` ``.', 'Return a backtick string that starts with `Hello, `, then `${name}`, then `!`.'],
        takeaway: 'Backtick strings let you drop values straight into text with `${…}`.',
      }),
      c('split-the-bill', 'easy', 'Split the bill', 'arithmetic', {
        brief: 'Dinner is over. Work out what each person pays.\n\n`share(bill, tipPercent, people)` adds the tip to the bill and divides it evenly. `share(100, 20, 4)` is `30`.',
        starter: 'function share(bill, tipPercent, people) {\n  return bill / people;\n}\n\nconsole.log(share(100, 20, 4));\n',
        solution: 'function share(bill, tipPercent, people) {\n  const total = bill + bill * (tipPercent / 100);\n  return total / people;\n}\n',
        tests: [
          { name: 'Splits a bill with a tip', call: 'share(100, 20, 4)', expected: '30' },
          { name: 'No tip', call: 'share(90, 0, 3)', expected: '30' },
          { name: 'Dining alone', call: 'share(50, 10, 1)', expected: '55' },
          { name: 'An awkward amount', call: 'share(80, 15, 2)', expected: '46' },
        ],
        hints: ['The tip is missing. How much is 20 percent of 100?', 'A percentage of the bill is `bill * (tipPercent / 100)`.', 'Make a `total` first: the bill plus the tip. Then divide `total` by `people`.'],
        takeaway: 'Name the steps in between, like `total`: the code then explains itself.',
      }),
      c('goldilocks', 'easy', 'Goldilocks', 'if and else', {
        brief: 'Taste the porridge. `feels(degrees)` returns:\n\n- `"too cold"` below 40\n- `"too hot"` above 60\n- `"just right"` for everything in between, 40 and 60 included',
        starter: 'function feels(degrees) {\n  // Your code here\n}\n\nconsole.log(feels(50));\n',
        solution: 'function feels(degrees) {\n  if (degrees < 40) return "too cold";\n  if (degrees > 60) return "too hot";\n  return "just right";\n}\n',
        tests: [
          { name: 'Cold porridge', call: 'feels(12)', expected: '"too cold"' },
          { name: 'Hot porridge', call: 'feels(85)', expected: '"too hot"' },
          { name: 'Perfect porridge', call: 'feels(50)', expected: '"just right"' },
          { name: 'Exactly 40', call: 'feels(40)', expected: '"just right"' },
          { name: 'Exactly 60', call: 'feels(60)', expected: '"just right"' },
        ],
        hints: ['There are three answers. Which two are easiest to check for?', '`if (degrees < 40) return "too cold";` handles the first one.', 'After checking for too cold and too hot, only one answer is left, so it needs no `if`.'],
        takeaway: 'Return early for the special cases, and the last line can be the normal one.',
      }),
    ],
  },
  {
    id: 'loops', title: 'Round and round', blurb: 'Doing things more than once',
    challenges: [
      c('liftoff', 'easy', 'Liftoff', 'loops', {
        brief: 'Mission control needs a countdown.\n\n`countdown(3)` returns `[3, 2, 1, "Liftoff!"]`.\n\nDon\'t worry about writing a loop that never ends: it gets stopped for you.',
        starter: 'function countdown(from) {\n  const steps = [];\n  // Add the numbers here\n\n  return steps;\n}\n\nconsole.log(countdown(3));\n',
        solution: 'function countdown(from) {\n  const steps = [];\n  for (let n = from; n > 0; n--) steps.push(n);\n  steps.push("Liftoff!");\n  return steps;\n}\n',
        tests: [
          { name: 'From three', call: 'countdown(3)', expected: '[3, 2, 1, "Liftoff!"]' },
          { name: 'From one', call: 'countdown(1)', expected: '[1, "Liftoff!"]' },
          { name: 'From zero: straight up', call: 'countdown(0)', expected: '["Liftoff!"]' },
          { name: 'A long one', call: 'countdown(20).length', expected: '21' },
        ],
        hints: ['Something repeats, and each time the number gets smaller.', 'A loop can count down: `for (let n = from; n > 0; n--) { … }`. What goes inside?', 'Inside the loop, `steps.push(n)`. After the loop, push `"Liftoff!"` once.'],
        takeaway: 'A loop needs a start, a reason to stop, and a step that gets it there.',
      }),
      c('vowel-hunt', 'easy', 'Vowel hunt', 'looping over text', {
        brief: '`countVowels(text)` returns how many vowels (`a e i o u`) are in some text. Capital letters count too.',
        starter: 'function countVowels(text) {\n  let count = 0;\n  for (const letter of text) {\n    // Is this letter a vowel?\n  }\n  return count;\n}\n\nconsole.log(countVowels("banana"));\n',
        solution: 'function countVowels(text) {\n  let count = 0;\n  for (const letter of text.toLowerCase()) {\n    if ("aeiou".includes(letter)) count++;\n  }\n  return count;\n}\n',
        tests: [
          { name: 'banana', call: 'countVowels("banana")', expected: '3' },
          { name: 'No vowels at all', call: 'countVowels("rhythm")', expected: '0' },
          { name: 'Capitals count', call: 'countVowels("AEIOU")', expected: '5' },
          { name: 'Nothing to read', call: 'countVowels("")', expected: '0' },
        ],
        hints: ['The loop already visits each letter. You only need a question to ask about it.', '`"aeiou".includes(letter)` is `true` for a vowel.', 'Add one to `count` when it is a vowel. For capitals, loop over `text.toLowerCase()`.'],
        takeaway: '`includes` turns "is it one of these?" into one short question.',
      }),
      c('fizzbuzz', 'medium', 'FizzBuzz', 'order of checks', {
        brief: 'The famous interview question. `fizzbuzz(n)` returns a list from 1 to `n`, except that:\n\n- multiples of 3 become `"Fizz"`\n- multiples of 5 become `"Buzz"`\n- multiples of both become `"FizzBuzz"`',
        starter: 'function fizzbuzz(n) {\n  const out = [];\n\n  return out;\n}\n\nconsole.log(fizzbuzz(15));\n',
        solution: 'function fizzbuzz(n) {\n  const out = [];\n  for (let i = 1; i <= n; i++) {\n    if (i % 15 === 0) out.push("FizzBuzz");\n    else if (i % 3 === 0) out.push("Fizz");\n    else if (i % 5 === 0) out.push("Buzz");\n    else out.push(i);\n  }\n  return out;\n}\n',
        tests: [
          { name: 'Up to 2', call: 'fizzbuzz(2)', expected: '[1, 2]' },
          { name: 'Up to 5', call: 'fizzbuzz(5)', expected: '[1, 2, "Fizz", 4, "Buzz"]' },
          { name: 'Number 15 is both', call: 'fizzbuzz(15)[14]', expected: '"FizzBuzz"' },
          { name: 'How many of each up to 100', call: '["Fizz", "Buzz", "FizzBuzz"].map((w) => fizzbuzz(100).filter((x) => x === w).length)', expected: '[27, 14, 6]' },
        ],
        hints: ['`i % 3` is what is left after dividing by 3. When is it 0?', 'If 15 comes out as `"Fizz"`, look at which question you ask first.', 'Check for both (`i % 15 === 0`) first, then 3, then 5, and otherwise push the number.'],
        takeaway: 'When checks overlap, ask the most specific question first.',
      }),
    ],
  },
  {
    id: 'collections', title: 'Lists and things', blurb: 'Arrays and objects',
    challenges: [
      c('shopping-total', 'easy', 'Shopping total', 'arrays of objects', {
        brief: 'Each item in the cart has a `price` and a `quantity`. `total(cart)` returns what it all costs.',
        starter: 'function total(cart) {\n  // Your code here\n}\n\nconsole.log(total([\n  { name: "tea", price: 4, quantity: 2 },\n  { name: "cake", price: 5, quantity: 1 },\n]));\n',
        solution: 'function total(cart) {\n  return cart.reduce((sum, item) => sum + item.price * item.quantity, 0);\n}\n',
        tests: [
          { name: 'Two teas and a cake', call: 'total([{ price: 4, quantity: 2 }, { price: 5, quantity: 1 }])', expected: '13' },
          { name: 'One kind of thing', call: 'total([{ price: 3, quantity: 10 }])', expected: '30' },
          { name: 'An empty cart costs nothing', call: 'total([])', expected: '0' },
          { name: 'Changed your mind about one', call: 'total([{ price: 9, quantity: 0 }, { price: 1, quantity: 1 }])', expected: '1' },
        ],
        hints: ['What does one line of the receipt cost? Start there.', 'Keep a running `sum` that starts at 0, and add `item.price * item.quantity` for every item.', '`for (const item of cart) sum += item.price * item.quantity;`, then return `sum`.'],
        takeaway: 'Start a running total at 0, and the empty list takes care of itself.',
      }),
      c('word-counter', 'medium', 'Word counter', 'objects as counters', {
        brief: '`countWords(text)` returns an object with how often each word appears, ignoring capitals.\n\n`countWords("no no yes")` is `{ no: 2, yes: 1 }`.',
        starter: 'function countWords(text) {\n  const counts = {};\n\n  return counts;\n}\n\nconsole.log(countWords("no no yes"));\n',
        solution: 'function countWords(text) {\n  const counts = {};\n  for (const word of text.toLowerCase().split(/\\s+/).filter(Boolean)) {\n    counts[word] = (counts[word] ?? 0) + 1;\n  }\n  return counts;\n}\n',
        tests: [
          { name: 'Counts repeats', call: 'countWords("no no yes")', expected: '{ no: 2, yes: 1 }' },
          { name: 'Ignores capitals', call: 'countWords("Row row ROW")', expected: '{ row: 3 }' },
          { name: 'Extra spaces are not words', call: 'countWords("  hi   there ")', expected: '{ hi: 1, there: 1 }' },
          { name: 'No text, no words', call: 'countWords("")', expected: '{}' },
        ],
        hints: ['First get a list of words, then visit each one.', '`counts[word]` is `undefined` the first time you meet a word. `(counts[word] ?? 0) + 1` copes with that.', 'For the spaces: `text.split(/\\s+/)` splits on any run of spaces, and `.filter(Boolean)` drops empty pieces.'],
        takeaway: 'An object makes a fine tally: look up the count, or start from 0.',
      }),
      c('group-the-party', 'medium', 'Group the party', 'grouping', {
        brief: 'Seat the guests by table.\n\n`groupBy(list, key)` returns an object: each value found under `key` leads to a list of the things that have it, in their original order.',
        starter: 'function groupBy(list, key) {\n\n}\n\nconsole.log(groupBy([\n  { name: "Ann", table: "A" },\n  { name: "Bo", table: "B" },\n  { name: "Cy", table: "A" },\n], "table"));\n',
        solution: 'function groupBy(list, key) {\n  const groups = {};\n  for (const item of list) {\n    groups[item[key]] ??= [];\n    groups[item[key]].push(item);\n  }\n  return groups;\n}\n',
        tests: [
          { name: 'Groups by table', call: 'groupBy([{ n: 1, t: "A" }, { n: 2, t: "B" }, { n: 3, t: "A" }], "t")', expected: '{ A: [{ n: 1, t: "A" }, { n: 3, t: "A" }], B: [{ n: 2, t: "B" }] }' },
          { name: 'Works with another key', call: 'Object.keys(groupBy([{ pet: "cat" }, { pet: "dog" }, { pet: "cat" }], "pet"))', expected: '["cat", "dog"]' },
          { name: 'Nobody came', call: 'groupBy([], "table")', expected: '{}' },
        ],
        hints: ['It is the word counter again, but each entry is a list instead of a number.', '`item[key]` (square brackets) reads the property whose name is in `key`.', 'If `groups[item[key]]` doesn\'t exist yet, make it `[]`. Then push the item into it.'],
        takeaway: '`thing.key` means the property called "key"; `thing[key]` means the one that `key` names.',
      }),
    ],
  },
  {
    id: 'ai-bugs', title: 'Catch the AI\'s bug', blurb: 'Code that looks right and isn\'t',
    challenges: [
      c('average-mistake', 'easy', 'An average mistake', 'reading code', {
        brief: 'An AI assistant wrote `average`. It looks fine and even works sometimes.\n\nRead it, find the **two** problems and fix them. An empty list should give `0`.',
        starter: '// Written by an AI assistant. Looks right, doesn\'t it?\nfunction average(numbers) {\n  let sum = 0;\n  for (let i = 1; i < numbers.length; i++) {\n    sum += numbers[i];\n  }\n  return sum / numbers.length;\n}\n\nconsole.log(average([0, 5, 10]));\n',
        solution: 'function average(numbers) {\n  if (numbers.length === 0) return 0;\n  let sum = 0;\n  for (let i = 0; i < numbers.length; i++) {\n    sum += numbers[i];\n  }\n  return sum / numbers.length;\n}\n',
        tests: [
          { name: 'The one the AI tried', call: 'average([0, 5, 10])', expected: '5' },
          { name: 'One it didn\'t', call: 'average([10, 20, 30])', expected: '20' },
          { name: 'A single number', call: 'average([7])', expected: '7' },
          { name: 'An empty list', call: 'average([])', expected: '0' },
        ],
        hints: ['The first number in the example is 0. What if it weren\'t?', 'What is the position of the first thing in a list?', 'Start the loop at `i = 0`. And 0 divided by 0 is `NaN`, so deal with an empty list before dividing.'],
        takeaway: 'One passing example proves little. Try the first item, one item and no items.',
      }),
      c('podium', 'medium', 'The podium', 'changing your input', {
        brief: '`topThree(scores)` should return the three highest scores, best first, and **leave the original list alone**.\n\nThe AI\'s version fails at both. Numbers sorted as text are a classic.',
        starter: '// Written by an AI assistant.\nfunction topThree(scores) {\n  return scores.sort().reverse().slice(0, 3);\n}\n\nconsole.log(topThree([5, 100, 20, 9]));\n',
        solution: 'function topThree(scores) {\n  return [...scores].sort((a, b) => b - a).slice(0, 3);\n}\n',
        tests: [
          { name: 'Highest first', call: 'topThree([5, 100, 20, 9])', expected: '[100, 20, 9]' },
          { name: 'Single digits', call: 'topThree([1, 2, 3, 4])', expected: '[4, 3, 2]' },
          { name: 'Fewer than three', call: 'topThree([8, 11])', expected: '[11, 8]' },
          { name: 'The original stays as it was', call: '(() => { const s = [3, 1, 2]; topThree(s); return s; })()', expected: '[3, 1, 2]' },
        ],
        hints: ['Look at what it returns for `[5, 100, 20, 9]`. In what order would a dictionary put them?', 'Give `sort` a comparison: `sort((a, b) => b - a)` puts the biggest number first.', '`sort` rearranges the list it is called on. Sort a copy: `[...scores]`.'],
        takeaway: '`sort()` compares as text and changes the list. Pass a comparison and sort a copy.',
      }),
      c('volume-knob', 'medium', 'The volume knob', 'zero is not nothing', {
        brief: 'Users complain: they mute the sound and it comes back at half volume.\n\n`volume(settings)` returns the saved `volume`, or `50` if there is none. `settings` may be missing altogether.',
        starter: '// Written by an AI assistant.\nfunction volume(settings) {\n  return settings.volume || 50;\n}\n\nconsole.log(volume({ volume: 80 }));\n',
        solution: 'function volume(settings) {\n  return settings?.volume ?? 50;\n}\n',
        tests: [
          { name: 'A saved volume', call: 'volume({ volume: 80 })', expected: '80' },
          { name: 'Muted stays muted', call: 'volume({ volume: 0 })', expected: '0' },
          { name: 'Nothing saved yet', call: 'volume({})', expected: '50' },
          { name: 'No settings at all', call: 'volume(undefined)', expected: '50' },
        ],
        hints: ['What does `0 || 50` give you?', '`||` skips every "falsy" value, 0 included. `??` skips only `null` and `undefined`.', '`settings?.volume` is `undefined` when `settings` is missing, instead of an error.'],
        takeaway: 'Use `??` for defaults: 0, an empty string and `false` are real answers.',
      }),
    ],
  },
  {
    id: 'functions', title: 'Function magic', blurb: 'Closures, recursion and waiting',
    challenges: [
      c('make-a-counter', 'medium', 'Make a counter', 'closures', {
        brief: '`makeCounter()` returns a function. Each time you call that function, it returns the next number: 1, 2, 3…\n\nTwo counters must not disturb each other.',
        starter: 'function makeCounter() {\n  return function () {\n    return 1;\n  };\n}\n\nconst next = makeCounter();\nconsole.log(next(), next(), next());\n',
        solution: 'function makeCounter() {\n  let count = 0;\n  return function () {\n    count++;\n    return count;\n  };\n}\n',
        tests: [
          { name: 'Starts at 1', call: 'makeCounter()()', expected: '1' },
          { name: 'Counts up', call: '(() => { const n = makeCounter(); return [n(), n(), n()]; })()', expected: '[1, 2, 3]' },
          { name: 'Counters are separate', call: '(() => { const a = makeCounter(), b = makeCounter(); a(); a(); return [a(), b()]; })()', expected: '[3, 1]' },
        ],
        hints: ['Something has to remember the number between calls. Where could it live?', 'The inner function can see variables of `makeCounter`, even after `makeCounter` has finished.', 'Put `let count = 0;` just above `return function`, then add one to it inside and return it.'],
        takeaway: 'A function keeps the variables around it. That is a closure.',
      }),
      c('russian-dolls', 'hard', 'Russian dolls', 'recursion', {
        brief: 'Lists inside lists inside lists. `flatten(list)` takes everything out, however deep, in order.\n\n`flatten([1, [2, [3]]])` is `[1, 2, 3]`. No peeking at `.flat()`.',
        starter: 'function flatten(list) {\n  const out = [];\n  for (const item of list) {\n    out.push(item);\n  }\n  return out;\n}\n\nconsole.log(flatten([1, [2, [3]]]));\n',
        solution: 'function flatten(list) {\n  const out = [];\n  for (const item of list) {\n    if (Array.isArray(item)) out.push(...flatten(item));\n    else out.push(item);\n  }\n  return out;\n}\n',
        tests: [
          { name: 'Already flat', call: 'flatten([1, 2])', expected: '[1, 2]' },
          { name: 'One level', call: 'flatten([1, [2, 3], 4])', expected: '[1, 2, 3, 4]' },
          { name: 'Very deep', call: 'flatten([[[["doll"]]]])', expected: '["doll"]' },
          { name: 'Empty dolls', call: 'flatten([[], [[]], 1])', expected: '[1]' },
        ],
        hints: ['`Array.isArray(item)` tells you whether an item is a doll with something inside.', 'If you had a function that could flatten the inner list… you are writing it.', 'For a list, `out.push(...flatten(item))`. For anything else, `out.push(item)`.'],
        takeaway: 'Recursion: handle one layer, and trust the same function with the rest.',
      }),
      c('try-again', 'hard', 'Try, try again', 'async and errors', {
        brief: 'Networks are flaky. `retry(task, times)` calls the async function `task` and returns its result. If it fails, try again, up to `times` tries in all. If the last one fails too, let its error through.',
        starter: 'async function retry(task, times) {\n  return task();\n}\n',
        solution: 'async function retry(task, times) {\n  for (let attempt = 1; ; attempt++) {\n    try {\n      return await task();\n    } catch (err) {\n      if (attempt >= times) throw err;\n    }\n  }\n}\n',
        tests: [
          { name: 'Works the first time', call: 'retry(async () => "ok", 3)', expected: '"ok"' },
          { name: 'Works the third time', call: '(() => { let n = 0; return retry(async () => { if (++n < 3) throw new Error("flaky"); return n; }, 5); })()', expected: '3' },
          { name: 'Gives up in the end', call: 'throws(() => retry(async () => { throw new Error("down"); }, 2))', expected: 'true' },
          { name: 'Tries exactly that often', call: '(async () => { let n = 0; try { await retry(async () => { n++; throw new Error("down"); }, 4); } catch {} return n; })()', expected: '4' },
        ],
        hints: ['A `try { … } catch (err) { … }` lets you carry on after an error. What should happen around it?', '`return task()` without `await` leaves before the error happens, so `catch` never sees it.', 'Loop over the attempts: `try { return await task(); }`, and in the `catch`, `throw err` only on the last one.'],
        takeaway: 'Inside `try`, write `return await`: without the `await`, the error slips past your `catch`.',
      }),
    ],
  },
];

export const BUILT_IN = PATH.flatMap((s) => s.challenges);
