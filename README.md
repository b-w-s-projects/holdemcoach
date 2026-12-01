# Hold'em Coach

Texas Hold'em against the phone, with a coach that teaches you to play well.

- **Play:** 2–9 players, five difficulty levels (Beginner never bluffs; Expert bluffs well and adjusts to you).
- **Coaching:** *Tips* (advice before every decision), *Review* (grades after each hand), or *Off*.
- **Learn:** seven short lessons, each with a 10-question drill. Pass with 7/10 to unlock the next.
- **Progress:** hands played, how loose or tight you play, good-decision rate, your biggest leaks, recent hand reviews.

Plain HTML/CSS/JS, no build step. Everything is saved on the phone only.

- `engine.js`: cards, hand ranking, betting, side pots
- `brain.js`: starting-hand ranking, win chances, coach advice and grading, computer players
- `learn.js`: lessons, drills, progress
- `npm test`: tests · `node tools/tune_levels.js`: measures the difficulty levels · `python3 tools/make_icons.py`: icons
