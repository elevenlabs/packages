---
"@elevenlabs/client": patch
---

Voice sessions on the web now request the screen wake lock again the next time the page becomes visible after the browser refused it, including when the first request was refused. A wake lock granted after the session ended is now released.
