-- Course content and enrolment: courses are made of modules, modules of items
-- (a reading page, an exercise or a link to a free resource). Trainees enrol
-- themselves and tick items off; the catalogue is ready to use on day one.
ALTER TABLE courses ADD
  category NVARCHAR(40) NULL,
  difficulty NVARCHAR(20) NULL CONSTRAINT ck_courses_difficulty CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  hours INT NULL CONSTRAINT ck_courses_hours CHECK (hours BETWEEN 1 AND 500);
GO

CREATE TABLE course_modules (
  id INT IDENTITY(1, 1) NOT NULL CONSTRAINT pk_course_modules PRIMARY KEY,
  course_id INT NOT NULL CONSTRAINT fk_course_modules_course REFERENCES courses (id) ON DELETE CASCADE,
  position INT NOT NULL,
  title NVARCHAR(200) NOT NULL,
  summary NVARCHAR(1000) NOT NULL CONSTRAINT df_course_modules_summary DEFAULT N''
);
GO

CREATE TABLE course_items (
  id INT IDENTITY(1, 1) NOT NULL CONSTRAINT pk_course_items PRIMARY KEY,
  module_id INT NOT NULL CONSTRAINT fk_course_items_module REFERENCES course_modules (id) ON DELETE CASCADE,
  position INT NOT NULL,
  kind NVARCHAR(20) NOT NULL CONSTRAINT ck_course_items_kind CHECK (kind IN ('page', 'exercise', 'link')),
  title NVARCHAR(200) NOT NULL,
  -- Markdown for pages and exercises; a short description for links.
  body NVARCHAR(MAX) NOT NULL CONSTRAINT df_course_items_body DEFAULT N'',
  url NVARCHAR(500) NULL,
  minutes INT NOT NULL CONSTRAINT df_course_items_minutes DEFAULT 10
);
GO

CREATE INDEX ix_course_modules_course ON course_modules (course_id, position);
CREATE INDEX ix_course_items_module ON course_items (module_id, position);
GO

CREATE TABLE enrolments (
  course_id INT NOT NULL CONSTRAINT fk_enrolments_course REFERENCES courses (id) ON DELETE CASCADE,
  trainee_id NVARCHAR(50) NOT NULL,
  status NVARCHAR(20) NOT NULL CONSTRAINT ck_enrolments_status CHECK (status IN ('active', 'dropped')),
  enrolled_at DATETIME2 NOT NULL CONSTRAINT df_enrolments_enrolled_at DEFAULT SYSUTCDATETIME(),
  CONSTRAINT pk_enrolments PRIMARY KEY (course_id, trainee_id)
);
GO

CREATE INDEX ix_enrolments_trainee ON enrolments (trainee_id);
GO

CREATE TABLE item_progress (
  item_id INT NOT NULL CONSTRAINT fk_item_progress_item REFERENCES course_items (id) ON DELETE CASCADE,
  trainee_id NVARCHAR(50) NOT NULL,
  completed_at DATETIME2 NOT NULL CONSTRAINT df_item_progress_completed_at DEFAULT SYSUTCDATETIME(),
  CONSTRAINT pk_item_progress PRIMARY KEY (item_id, trainee_id)
);
GO

-- Catalogue details for the existing courses.
UPDATE courses SET category = N'Web', difficulty = 'beginner', hours = 20 WHERE title = N'Web basics';
UPDATE courses SET category = N'Web', difficulty = 'intermediate', hours = 30 WHERE title = N'React for real projects';
UPDATE courses SET category = N'AI', difficulty = 'intermediate', hours = 25 WHERE title = N'Practical AI';
UPDATE courses SET category = N'Tools', difficulty = 'beginner', hours = 2 WHERE title = N'Live class: Git together';
UPDATE courses SET category = N'Web', difficulty = 'beginner', hours = 8 WHERE title = N'Workshop: build a landing page in a day';
GO

-- Six new courses, published and ready to enrol in.
INSERT INTO courses (title, description, type, credits, pass_mark, instructor_id, published, category, difficulty, hours)
VALUES
  (N'JavaScript fundamentals',
   N'Variables, functions, arrays, objects and the DOM: the language every web page runs. Ends with a small interactive menu page.',
   'module', 10, 60, 'instructor-omar', 1, N'Web', 'beginner', 25),
  (N'Python for beginners',
   N'Your first programming language, step by step: values, decisions, loops, functions and files. Ends with a small expense tracker.',
   'module', 10, 60, 'instructor-dana', 1, N'Programming', 'beginner', 25),
  (N'Databases and SQL',
   N'How apps store data: tables, keys and the SQL to read and change them. Practise on a shop''s orders.',
   'module', 10, 60, 'instructor-omar', 1, N'Data', 'beginner', 15),
  (N'Git and GitHub for teams',
   N'Save your work safely, go back in time, and work with others through branches and pull requests.',
   'module', 5, 60, 'instructor-omar', 1, N'Tools', 'beginner', 8),
  (N'Freelancing and client work',
   N'Find your first clients, write a clear quote, agree the scope, communicate well and get paid.',
   'module', 5, 60, 'instructor-dana', 1, N'Career', 'beginner', 10),
  (N'English for tech work',
   N'The English you need to read documentation, write commit messages, and talk to clients and teammates with confidence.',
   'module', 5, 60, 'instructor-dana', 1, N'Career', 'beginner', 12);
GO

-- Builds the modules and items below, in one batch: a table variable lives only
-- as long as its batch. @content has one row per item.
DECLARE @content TABLE (
  course NVARCHAR(200), module_pos INT, module_title NVARCHAR(200), module_summary NVARCHAR(1000),
  pos INT, kind NVARCHAR(20), title NVARCHAR(200), body NVARCHAR(MAX), url NVARCHAR(500), minutes INT
);

INSERT INTO @content VALUES
-- Web basics
(N'Web basics', 1, N'How the web works', N'What happens between typing an address and seeing a page.',
 1, 'page', N'From address to page',
 N'## What happens when you open a page

1. You type an address such as `zaytoun-bakery.com`.
2. **DNS** turns that name into the address of a server.
3. Your browser sends an **HTTP request** to the server: "please send me the home page".
4. The server answers with an **HTTP response**: a status code (200 means OK, 404 means not found) and the page itself.
5. The browser reads the HTML, downloads the CSS, images and JavaScript it mentions, and draws the page.

Every web project you build for a client follows this path. When something is slow or broken, ask: which step failed?', NULL, 10),
(N'Web basics', 1, NULL, NULL,
 2, 'link', N'MDN: How the web works',
 N'A short, clear article from Mozilla, the makers of Firefox. Read it after the page above.',
 N'https://developer.mozilla.org/en-US/docs/Learn_web_development/Getting_started/Web_standards/How_the_web_works', 15),
(N'Web basics', 1, NULL, NULL,
 3, 'exercise', N'Look inside a real page',
 N'Open any website you like in Chrome or Firefox. Press **F12** to open the developer tools.

1. In the **Elements** tab, find the main heading of the page.
2. In the **Network** tab, reload the page. How many requests were made? Which one took the longest?
3. Write three sentences about what you found, in your own words.', NULL, 20),
(N'Web basics', 2, N'HTML: the structure', N'Headings, paragraphs, links, images, lists and forms.',
 1, 'page', N'Your first HTML page',
 N'## The skeleton

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Zaytoun Bakery</title>
  </head>
  <body>
    <h1>Zaytoun Bakery</h1>
    <p>Fresh bread every morning in Amman.</p>
    <a href="tel:+962790000000">Call us</a>
  </body>
</html>
```

- `head` holds information about the page; `body` holds what people see.
- Use **one** `h1` per page, then `h2`, `h3` for sections.
- Links use `a href`; images use `img src` **and** an `alt` text for people who cannot see the image.', NULL, 20),
(N'Web basics', 2, NULL, NULL,
 2, 'link', N'freeCodeCamp: Responsive Web Design',
 N'Free, interactive lessons where you write HTML and CSS in the browser. Do the first two projects.',
 N'https://www.freecodecamp.org/learn/2022/responsive-web-design/', 120),
(N'Web basics', 2, NULL, NULL,
 3, 'exercise', N'A page for a local business',
 N'Build a one-page site for a real or imagined small business near you. It must have:

- a heading with the business name and one paragraph about it
- a list of at least four products or services with prices
- a phone link (`tel:`) and an image with a good `alt` text

Open the coding workspace from this course and commit your `index.html`.', NULL, 60),
(N'Web basics', 3, N'CSS and phones', N'Make the page look good, on a phone first.',
 1, 'page', N'Styling with CSS',
 N'## Rules, selectors and classes

```css
body { font-family: system-ui, sans-serif; margin: 0; }
.card { padding: 1rem; border-radius: 12px; background: #f3efe6; }
.menu { display: grid; gap: 1rem; }
@media (min-width: 720px) {
  .menu { grid-template-columns: 1fr 1fr; }
}
```

- Link the file from the head: `<link rel="stylesheet" href="style.css">`.
- Give elements a **class** and style the class, not each element.
- **Phone first**: write the styles for a narrow screen, then add a media query for wider ones.
- Use `rem` and `%`, not fixed pixel widths, and `max-width: 100%` on images.', NULL, 20),
(N'Web basics', 3, NULL, NULL,
 2, 'exercise', N'Make it work on a phone',
 N'Add a `style.css` to your business page. Show the products as cards, one per row on a phone and two per row on a laptop. Test it with the device toolbar in the developer tools (Ctrl+Shift+M). Commit and open a pull request for review.', NULL, 60),

-- JavaScript fundamentals
(N'JavaScript fundamentals', 1, N'Values and decisions', N'Variables, types and if statements.',
 1, 'page', N'Variables and types',
 N'## Storing values

```js
const shop = ''Zaytoun Bakery''; // text (a string)
let breadsLeft = 40;           // a number that changes
const isOpen = true;           // true or false (a boolean)
breadsLeft = breadsLeft - 1;
```

- Use `const` by default, and `let` only when the value must change.
- Strings go in quotes, numbers do not.
- `console.log(breadsLeft)` prints a value in the browser console (F12).', NULL, 15),
(N'JavaScript fundamentals', 1, NULL, NULL,
 2, 'page', N'Making decisions',
 N'## if, else

```js
const hour = new Date().getHours();
if (hour >= 7 && hour < 14) {
  console.log(''We are open'');
} else {
  console.log(''We are closed. See you at 7!'');
}
```

`&&` means **and**, `||` means **or**, `===` checks that two values are equal.', NULL, 15),
(N'JavaScript fundamentals', 1, NULL, NULL,
 3, 'link', N'javascript.info: The JavaScript language',
 N'A complete, free tutorial with tasks after each chapter. Read chapters 2.1 to 2.10.',
 N'https://javascript.info/first-steps', 90),
(N'JavaScript fundamentals', 2, N'Functions, arrays and objects', N'Group code and data so you can reuse it.',
 1, 'page', N'Functions',
 N'## Write it once, use it many times

```js
function priceWithDelivery(price, distanceKm) {
  const delivery = distanceKm > 5 ? 2 : 1;
  return price + delivery;
}
priceWithDelivery(3.5, 8); // 5.5
```

A function takes **inputs** (parameters) and **returns** a result. Give it a name that says what it does.', NULL, 15),
(N'JavaScript fundamentals', 2, NULL, NULL,
 2, 'page', N'Arrays and objects',
 N'## Lists and records

```js
const menu = [
  { name: ''Kaak'', price: 0.5 },
  { name: ''Manakish'', price: 1.25 },
];
const names = menu.map((item) => item.name);          // [''Kaak'', ''Manakish'']
const cheap = menu.filter((item) => item.price < 1);  // only Kaak
const total = menu.reduce((sum, item) => sum + item.price, 0);
```

An **array** is an ordered list; an **object** groups named values. `map`, `filter` and `reduce` are the three you will use every day.', NULL, 20),
(N'JavaScript fundamentals', 2, NULL, NULL,
 3, 'exercise', N'The order total',
 N'Write a function `orderTotal(order)` that takes an array of `{ name, price, quantity }` and returns the total price, rounded to two decimals. Add a 10% discount when the total is above 20 JD. Test it with three different orders and commit your file.', NULL, 45),
(N'JavaScript fundamentals', 3, N'The page comes alive', N'Change the page with the DOM and react to clicks.',
 1, 'page', N'The DOM and events',
 N'## Changing the page

```html
<button id="add">Add Kaak</button>
<p>Items in your order: <span id="count">0</span></p>
<script>
  let count = 0;
  document.querySelector(''#add'').addEventListener(''click'', () => {
    count += 1;
    document.querySelector(''#count'').textContent = count;
  });
</script>
```

`querySelector` finds an element; `addEventListener` runs your function when something happens; `textContent` changes the text.', NULL, 20),
(N'JavaScript fundamentals', 3, NULL, NULL,
 2, 'exercise', N'Final project: an interactive menu',
 N'Build a menu page for a café: show the items from an array, let the visitor add items to an order, and show the total live. It must work on a phone. Commit it in the workspace and open a pull request; your instructor reviews it.', NULL, 120),

-- React for real projects
(N'React for real projects', 1, N'Components', N'Build pages from small, reusable pieces.',
 1, 'page', N'Thinking in components',
 N'## One job per component

A page is a tree of components: `App` contains a `Header`, a `ProductList`, and each `ProductCard`.

```jsx
function ProductCard({ name, price }) {
  return (
    <div className="card">
      <h3>{name}</h3>
      <p>{price.toFixed(2)} JD</p>
    </div>
  );
}
```

Props are a component''s inputs. If you copy and paste the same markup twice, it should probably be a component.', NULL, 20),
(N'React for real projects', 1, NULL, NULL,
 2, 'link', N'react.dev: Quick Start',
 N'The official tutorial. Do "Quick Start" and "Thinking in React".',
 N'https://react.dev/learn', 90),
(N'React for real projects', 2, N'State and data', N'Make components remember things and load data from an API.',
 1, 'page', N'State with useState',
 N'## Remembering things

```jsx
function Counter() {
  const [count, setCount] = useState(0);
  return <button onClick={() => setCount(count + 1)}>Ordered {count}</button>;
}
```

Call the setter to change state; React then draws the component again. Never change state variables directly.', NULL, 15),
(N'React for real projects', 2, NULL, NULL,
 2, 'page', N'Loading data',
 N'## useEffect and fetch

```jsx
const [items, setItems] = useState([]);
const [error, setError] = useState(null);
useEffect(() => {
  fetch(''/api/menu'')
    .then((r) => r.json())
    .then(setItems)
    .catch(() => setError(''Could not load the menu''));
}, []);
```

Always show three states: **loading**, **error** and **the data**. Clients notice when a page is blank with no explanation.', NULL, 20),
(N'React for real projects', 2, NULL, NULL,
 3, 'exercise', N'Client project: a menu with a cart',
 N'Rebuild your JavaScript menu in React: components for the list, the card and the cart, state for the cart, and a "Send order on WhatsApp" link that fills in the message. Open a pull request for review.', NULL, 180),

-- Practical AI
(N'Practical AI', 1, N'What language models can and cannot do', N'Useful mental models before you build anything.',
 1, 'page', N'How a language model answers',
 N'## Predicting the next words

A language model writes the most likely continuation of the text it is given. That makes it great at drafting, summarising and rephrasing, and risky for facts it was never shown.

**Good uses for a small business:** drafting replies to customers, turning notes into a product description, translating between Arabic and English, sorting messages.

**Be careful with:** prices, opening hours and anything legal or medical. Give the model those facts in the prompt, and ask a person to check.', NULL, 15),
(N'Practical AI', 1, NULL, NULL,
 2, 'link', N'Anthropic: Prompt engineering overview',
 N'Official guidance on writing clear prompts, with examples.',
 N'https://docs.anthropic.com/en/docs/build-with-claude/prompt-engineering/overview', 30),
(N'Practical AI', 2, N'Prompts that work', N'Structure, examples and limits.',
 1, 'page', N'A prompt template for businesses',
 N'## Five parts

1. **Role:** "You answer customer messages for Zaytoun Bakery in Amman."
2. **Facts:** opening hours, prices, delivery areas.
3. **Rules:** "Never promise a delivery time. If you do not know, say you will ask the owner."
4. **Tone:** "Warm and short, in the language the customer used."
5. **Example:** one good question and answer.

Test the prompt with ten real messages, including rude and unclear ones, before you give it to a client.', NULL, 20),
(N'Practical AI', 2, NULL, NULL,
 2, 'exercise', N'Write and test a reply assistant prompt',
 N'Pick a business. Write a prompt with all five parts, then test it with ten customer messages (at least three in Arabic). Record where it went wrong and how you changed the prompt.', NULL, 60),
(N'Practical AI', 3, N'Safety and cost', N'Keep keys secret, data private and bills small.',
 1, 'page', N'Running AI in a real product',
 N'## Before you ship

- The API key lives on the **server** as a secret, never in the browser or the repository.
- **Cache** answers to repeated questions and **limit** calls per user per hour.
- Do not send personal data you do not need.
- Show people that an answer came from AI, and let a person make the final decision.

Jiwar itself works this way: look at how the AI tutor on this page answers only from the course notes.', NULL, 15),

-- Python for beginners
(N'Python for beginners', 1, N'First steps', N'Install nothing: start in the browser.',
 1, 'page', N'Your first program',
 N'## Hello, Python

```python
name = input("What is your name? ")
print("Welcome to Jiwar,", name)
```

- `print` shows something; `input` asks a question.
- Variables are names for values: `price = 1.5`.
- Python uses **indentation** (four spaces) to group lines, not brackets.

You can run Python in the browser at python.org/shell or in the coding workspace.', NULL, 15),
(N'Python for beginners', 1, NULL, NULL,
 2, 'link', N'The official Python tutorial',
 N'Read sections 3 and 4.1 to 4.7.',
 N'https://docs.python.org/3/tutorial/introduction.html', 60),
(N'Python for beginners', 2, N'Decisions and loops', N'Make the program choose and repeat.',
 1, 'page', N'if and for',
 N'## Choosing and repeating

```python
prices = [0.5, 1.25, 2.0]
total = 0
for price in prices:
    total += price
if total > 3:
    print("Free delivery!")
else:
    print("Delivery costs 1 JD")
```

`for` repeats for each item in a list; `if`, `elif` and `else` choose what to do.', NULL, 20),
(N'Python for beginners', 2, NULL, NULL,
 2, 'exercise', N'The multiplication table',
 N'Write a program that asks for a number and prints its multiplication table from 1 to 10. Then change it so it refuses anything that is not a whole number between 1 and 20.', NULL, 30),
(N'Python for beginners', 3, N'Functions and a real project', N'Organise your code and keep data in a file.',
 1, 'page', N'Functions and files',
 N'## Reusable steps, saved data

```python
import csv

def add_expense(path, item, amount):
    with open(path, "a", newline="") as f:
        csv.writer(f).writerow([item, amount])

def total(path):
    with open(path) as f:
        return sum(float(row[1]) for row in csv.reader(f))
```

Use `def` to create a function. `with open(...)` opens a file and closes it again safely.', NULL, 20),
(N'Python for beginners', 3, NULL, NULL,
 2, 'exercise', N'Final project: an expense tracker',
 N'Build a command-line expense tracker: add an expense, list all expenses, and show the total per category. Save the data in a CSV file. Commit it and open a pull request.', NULL, 120),

-- Databases and SQL
(N'Databases and SQL', 1, N'Tables and keys', N'How data is organised.',
 1, 'page', N'Tables, rows and keys',
 N'## A shop''s data

| orders | | |
|---|---|---|
| id | customer | total |
| 1 | Hiba | 12.50 |

- A **table** holds one kind of thing; each **row** is one of them.
- The **primary key** (`id`) identifies a row.
- A **foreign key** points at a row in another table: `order_items.order_id` points at `orders.id`.
- Keep each fact in one place. If a customer''s phone number is in ten rows, it will be wrong in some of them.', NULL, 15),
(N'Databases and SQL', 2, N'Reading data', N'SELECT, WHERE, ORDER BY and JOIN.',
 1, 'page', N'Asking questions with SELECT',
 N'## The four you need first

```sql
SELECT customer, total FROM orders WHERE total > 10 ORDER BY total DESC;

SELECT o.id, c.name, o.total
FROM orders o
JOIN customers c ON c.id = o.customer_id;

SELECT customer_id, COUNT(*) AS orders, SUM(total) AS spent
FROM orders GROUP BY customer_id;
```', NULL, 20),
(N'Databases and SQL', 2, NULL, NULL,
 2, 'link', N'SQLBolt: interactive SQL lessons',
 N'Short lessons with exercises in the browser. Do lessons 1 to 12.',
 N'https://sqlbolt.com/', 90),
(N'Databases and SQL', 3, N'Changing data safely', N'INSERT, UPDATE, DELETE and parameters.',
 1, 'page', N'Changing data and SQL injection',
 N'## Never build SQL from text the user typed

```js
// Dangerous: a name like  x'' OR ''1''=''1  changes the query
db.query("SELECT * FROM users WHERE name = ''" + name + "''");
// Safe: the value is sent separately and is always treated as data
db.query(''SELECT * FROM users WHERE name = @name'', { name });
```

Always use parameters. Every query in Jiwar does.', NULL, 15),
(N'Databases and SQL', 3, NULL, NULL,
 2, 'exercise', N'Design a database for a bakery',
 N'Design the tables for a bakery that takes orders: customers, products, orders and the items in each order. Write the `CREATE TABLE` statements with primary and foreign keys, then three queries: today''s orders, the best-selling product, and the best customer.', NULL, 60),

-- Git and GitHub for teams
(N'Git and GitHub for teams', 1, N'Saving your work', N'Commits and history.',
 1, 'page', N'Commits',
 N'## A save point with a message

```bash
git init
git add index.html
git commit -m "Add the menu section"
git log --oneline
```

A **commit** is a snapshot of your files with a message saying why. Small commits with clear messages make it easy to find and undo mistakes.', NULL, 15),
(N'Git and GitHub for teams', 2, N'Working together', N'Branches, pull requests and reviews.',
 1, 'page', N'Branches and pull requests',
 N'## Never work straight on main

1. `git switch -c add-contact-form`
2. Commit your changes on the branch and push it.
3. Open a **pull request**. A teammate reads the changes, comments on lines, and approves or asks for changes.
4. After approval, merge into `main`.

The coding workspace in every Jiwar course works exactly like this.', NULL, 15),
(N'Git and GitHub for teams', 2, NULL, NULL,
 2, 'link', N'GitHub Skills: Introduction to GitHub',
 N'A free, guided course inside a real GitHub repository.',
 N'https://skills.github.com/', 60),
(N'Git and GitHub for teams', 2, NULL, NULL,
 3, 'exercise', N'Your first pull request',
 N'In the coding workspace, create a branch, change your page, commit twice with clear messages, and open a pull request. Answer one review comment from your instructor.', NULL, 30),

-- Freelancing and client work
(N'Freelancing and client work', 1, N'Finding clients', N'Start close to home.',
 1, 'page', N'Your first three clients',
 N'## Start with people who already know you

- Shops, cafés and services in your area that have no website or only a social media page.
- Show **one** finished example (your Jiwar portfolio) instead of a long list of skills.
- Offer a clear package: "A one-page website in a week for a fixed price" is easier to say yes to than "I build websites".

Every Jiwar project you complete is added to your public portfolio.', NULL, 15),
(N'Freelancing and client work', 2, N'Quotes and scope', N'Agree what you will deliver before you start.',
 1, 'page', N'Writing a quote',
 N'## A good quote has

1. **What** you will deliver, as a list ("a home page, a menu page, a contact form").
2. **What is not included** ("logo design, online payments").
3. **When**: the delivery date and when you need the client''s texts and photos.
4. **Price** and how it is paid (for example: a part before you start, the rest on delivery).
5. **Revisions**: how many rounds of changes are included.

Write it down and send it, even to a friend. It protects both of you.', NULL, 20),
(N'Freelancing and client work', 2, NULL, NULL,
 2, 'exercise', N'Write a quote',
 N'A café asks for "a website with our menu and a way to order". Write a one-page quote with all five parts. Your instructor will play the client and reply.', NULL, 45),
(N'Freelancing and client work', 3, N'Communication', N'Keep clients informed and happy.',
 1, 'page', N'Updates, feedback and hand-over',
 N'## Habits clients remember

- Send a short update every two or three days, even if it is "on track, no questions".
- Ask for feedback on something they can see (a link), not a description.
- When you finish, hand over: how to change a text or a price, and who to call if something breaks.
- Ask happy clients for a short testimonial and permission to show the project.', NULL, 15),

-- English for tech work
(N'English for tech work', 1, N'Reading documentation', N'Find the answer quickly.',
 1, 'page', N'How to read docs',
 N'## Skim, then read

- Read the **headings** and **code examples** first; they often answer the question.
- Words you will see everywhere: *parameter* (an input), *return* (the result), *deprecated* (old, do not use), *optional*, *default*.
- Paste an unknown sentence into a translator, but keep the code and names in English.', NULL, 15),
(N'English for tech work', 2, N'Writing at work', N'Commit messages, issues and pull requests.',
 1, 'page', N'Short, clear writing',
 N'## Patterns that work

- **Commit message:** start with a verb in the present tense. "Add contact form", "Fix price rounding".
- **Pull request:** what changed, why, and how you tested it.
- **Asking for help:** what you tried, what you expected, what happened instead (with the error message).', NULL, 15),
(N'English for tech work', 2, NULL, NULL,
 2, 'exercise', N'Rewrite these messages',
 N'Rewrite each message clearly: (1) the commit message "stuff", (2) the help request "it doesnt work pls help", (3) a pull request description for a change that adds a phone number to the footer.', NULL, 20),
(N'English for tech work', 3, N'Talking to clients', N'Polite, clear and confident.',
 1, 'page', N'Useful phrases',
 N'## For calls and messages

- "Could you send me the texts for the home page by Thursday?"
- "Just to confirm: you would like the menu in Arabic and English."
- "That is not included in this project, but I can quote it separately."
- "The first version is ready. Here is the link; I would love your feedback."
- "Thank you for working with me. Would you be happy to write a short testimonial?"', NULL, 15);

-- Modules: one per (course, module_pos), taking the title from the item that names it.
INSERT INTO course_modules (course_id, position, title, summary)
SELECT c.id, x.module_pos, x.module_title, x.module_summary
FROM @content x JOIN courses c ON c.title = x.course
WHERE x.module_title IS NOT NULL;

INSERT INTO course_items (module_id, position, kind, title, body, url, minutes)
SELECT m.id, x.pos, x.kind, x.title, x.body, x.url, x.minutes
FROM @content x
JOIN courses c ON c.title = x.course
JOIN course_modules m ON m.course_id = c.id AND m.position = x.module_pos;

GO

-- Demo trainees are already enrolled where they have progress.
INSERT INTO enrolments (course_id, trainee_id, status)
SELECT id, 'trainee-ahmad', 'active' FROM courses WHERE title IN (N'Web basics', N'JavaScript fundamentals', N'React for real projects');
INSERT INTO enrolments (course_id, trainee_id, status)
SELECT id, 'trainee-mariam', 'active' FROM courses WHERE title IN (N'Web basics', N'Python for beginners');
INSERT INTO enrolments (course_id, trainee_id, status)
SELECT id, 'trainee-yousef', 'active' FROM courses WHERE title IN (N'Web basics', N'React for real projects');
