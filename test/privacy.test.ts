import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const page = readFileSync('src/pages/Privacy.tsx', 'utf8');

describe('privacy page', () => {
  it('has no placeholder or draft wording left', () => {
    expect(page).not.toMatch(/hackathon|starting draft|confirm with|\[[A-Z ]{4,}/i);
  });

  it('names everything the group suggestion sends to the AI, and what is never sent', () => {
    for (const field of ['first name', 'neighbourhood', 'gender', 'marital', 'work', 'visiting Lagos', 'ministries you ticked', 'hoping to find']) {
      expect(page.replace(/\s+/g, ' ')).toContain(field);
    }
    expect(page.replace(/\s+/g, ' ')).toMatch(/Never:<\/strong> your prayer requests/);
  });
});

describe('home page', () => {
  it('has no hackathon or judges wording', () => {
    const home = readFileSync(new URL('../src/pages/Home.tsx', import.meta.url), 'utf8');
    expect(home).not.toMatch(/hackathon|judges|challenge 0?2|simulated/i);
  });
});
