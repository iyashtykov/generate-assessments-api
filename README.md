# Generate assessments API example

A Codio extension that generates assessments with AI, saves them in the project and puts them on a guide page. It shows the [assessments API](https://codio.github.io/client/codioIDE.guides.assessments.html), so you can copy the part you need from `index.js`.

To add or change the pages themselves see [guides-structure-api](https://github.com/iyashtykov/guides-structure-api).

## How to use

The panel works in the author's project. Drag it by the title, collapse it with "–". The result or the error is printed at the bottom.

1. Choose a page. Its text and the files it opens are the context for the AI, and the assessment is added to it.
2. Choose a type and write what to ask about.
3. Press **Generate** and look at the result, then save it with one of the two buttons.

| Button | What it does | API |
|---|---|---|
| Generate | makes one assessment and prints it, nothing is saved yet | `generate` |
| Save and add to the page | saves it and adds its button to the end of the page | `save`, `structure.update` |
| Save and open in the editor | saves it and opens its settings, does not add it to the page | `save`, `openEditor` |
| Generate all types and add to the page | makes all 5 types at the same time | `generate` in parallel |
| List assessments | prints all assessments of the project and the pages they are on | `list`, `findIds` |

Types: multiple choice, fill in the blanks, free text, Parsons puzzle, standard code test. Other types cannot be generated.

One assessment takes 2-5 seconds, a code test 12-15 seconds.

## Install

1. Organization → Extensions → Add extension → `https://github.com/iyashtykov/generate-assessments-api`, then activate it with the plug icon and confirm with **Yes**.
2. Publish the assignment: only published ones are in the course Overview. Then Course → Overview → assignment Settings → Virtual Coach: turn on **Generate assessments API**, save. To turn it on for the whole course, without publishing, use Course → Extensions.
3. Open the assignment for editing (course → Edit Assignments) and reload the page if it was open.

After a change in `index.js` or `metadata.json` create a new GitHub release, then press **Check for Updates** in the organization extensions.

To try your changes without a release, use [development mode](https://docs.codio.com/instructors/setupcourses/custom-coach-extensions.html): only you see the extension then.

## Files

- `index.js`: the example. The API calls are in the numbered blocks 1-4, the panel is at the end.
- `metadata.json`: `user_type: instructor` and `component: assignment-author`, so only teachers get it, and only in the author's project.

## The request

```js
const { assessment, files } = await codioIDE.guides.assessments.generate({
  assessmentType: codioIDE.guides.assessments.GENERATE_ALLOWED_TYPES.MULTIPLE_CHOICE,
  guidesContent: '# Loops\nA for loop repeats code.', // page text
  filesList: [{ path: 'loop.py', content: 'for i in range(3):\n    print(i)' }], // can be empty
  userIntro: 'Ask what range(3) does' // your prompt
})
await codioIDE.guides.assessments.save(assessment, files)
```

`files` is empty for all types except the code test: there it has the program with the solution.

## Good to know

Checked on 2026-12-29.

- **Saved is not on the page:** `save` only writes `.guides/assessments/<taskId>.json` and the files. Students see the assessment after its button is in the page text: `{Check It!|assessment}(<taskId>)`.
- **`save` overwrites files:** a generated file replaces a project file with the same path. The example asks first.
- **`openEditor`** needs `{ assessment }`. With the assessment itself it opens an empty form.
- **The editor must be open** to change a page. While the guide is in preview, press **Edit** in the guide first.
- **Check the result:** the AI can make mistakes, read the question and the answers before you publish. The full JSON is in the browser console.
