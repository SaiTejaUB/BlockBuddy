const express = require("express");
const path = require("path");

const app = express();
const PORT = 3000;

// serve everything in the src/ folder as static files
// so index.html, app.js, style.css, config.js all just work automatically
app.use(express.static(path.join(__dirname, "src")));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "src", "index.html"));
});

app.listen(PORT, () => {
  console.log("blockbuddy running at http://localhost:" + PORT);
});
