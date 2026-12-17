import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { extractSections, isIndexStale, renderIndex } from "../lib/skill-index.mjs";

function fixture() {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "skills-"));
	const put = (name, text) => {
		fs.mkdirSync(path.join(dir, name), { recursive: true });
		if (text !== null) fs.writeFileSync(path.join(dir, name, "SKILL.md"), text);
	};
	put("beta", '---\nname: beta\ndescription: "Quoted | pipe\n  second line"\n---\n\n# Beta\n');
	put("alpha", "---\nname: alpha\ndescription: Does alpha things.\n---\n\n# Alpha\n\n## When\n\nx\n\n## Rules\n\ny\n");
	put("stray", null);
	return dir;
}

test("rows sorted, stray ignored, columns filled", () => {
	const dir = fixture();
	const md = renderIndex(dir);
	assert.ok(md.includes("| Skill | Bytes | Description | Sections |"));
	assert.ok(md.indexOf("alpha") < md.indexOf("beta"));
	assert.ok(!md.includes("stray"));
	const bytes = fs.statSync(path.join(dir, "alpha", "SKILL.md")).size;
	assert.ok(md.includes(`| alpha | ${bytes} | Does alpha things. | When (L8-L11), Rules (L12-L14) |`));
});

test("quoted multi-line description collapses and escapes pipes; no sections is -", () => {
	const md = renderIndex(fixture());
	const row = md.split("\n").find((l) => l.startsWith("| beta "));
	assert.match(row, /Quoted \\\| pipe second line \| - \|$/);
});

test("headings inside fenced code are not sections", () => {
	const dir = fixture();
	fs.mkdirSync(path.join(dir, "delta"));
	fs.writeFileSync(
		path.join(dir, "delta", "SKILL.md"),
		"---\ndescription: D.\n---\n## Real\n````markdown\n## Summary\n```\n## Still code\n````\n~~~\n## Tilde code\n~~~\n## After\n",
	);
	const row = renderIndex(dir).split("\n").find((l) => l.startsWith("| delta "));
	assert.match(row, /\| Real \(L4-L12\), After \(L13-L13\) \|$/);
});

test("extractSections computes exact 1-based line ranges across frontmatter and fenced blocks", () => {
	const text = [
		"---",
		"name: sample",
		"description: test",
		"---",
		"# Sample",
		"## Intro",
		"line 7",
		"```luau",
		"## Not A Section",
		"```",
		"## Deep Dive",
		"line 12",
		"",
	].join("\n");
	assert.deepEqual(extractSections(text), [
		{ title: "Intro", start: 6, end: 10 },
		{ title: "Deep Dive", start: 11, end: 12 },
	]);
});

test("falls back to first non-heading line", () => {
	const dir = fixture();
	fs.mkdirSync(path.join(dir, "gamma"));
	fs.writeFileSync(path.join(dir, "gamma", "SKILL.md"), "# Gamma\n\nFirst body line.\n");
	assert.ok(renderIndex(dir).includes("First body line."));
});

test("isIndexStale tracks disk", () => {
	const dir = fixture();
	const index = path.join(dir, "INDEX.md");
	assert.equal(isIndexStale(dir, index), true);
	fs.writeFileSync(index, renderIndex(dir));
	assert.equal(isIndexStale(dir, index), false);
	fs.appendFileSync(path.join(dir, "alpha", "SKILL.md"), "\n## More\n");
	assert.equal(isIndexStale(dir, index), true);
});
