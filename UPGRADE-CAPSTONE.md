# Capstone upgrade (6 months) — kya badla aur kaise chalayein

## Deploy (zaroori, is order me)
1. `npx firebase deploy --project YOUR_PROJECT_ID --only firestore:rules,firestore:indexes`
   (naye rules bulk edit / purani results import ke liye zaroori hain; indexes build hone me kuch minute lagte hain)
2. `npm ci && npm run build` phir Vercel par deploy.
3. Admin login → **Campus / Slot / Batch / Capstone** page → upar **Capstone setup** card →
   "Capstone 3" select rehne dein → **Create capstones & move existing students**.
   Ye Capstone 1–6 bana deta hai aur maujooda saare students Capstone 3 me chale jate hain (marks wahi rehte hain).

## Naya kya hai
- **Capstones**: har student ka har capstone me alag record (alag trainer, marks, result). Naya capstone chahiye
  to Catalog page me type `capstone` select karke add kar dein.
- **Students page filters**: Capstone, Batch, Campus, Slot, Trainer (Unassigned bhi), Result (Pending / Pass / Fail / Absent).
  Filters URL me save hote hain, link share ho sakta hai. "Export filtered list (CSV)" bhi hai.
- **Bulk edit (admin)**: checkboxes se select, ya "Select ALL students matching these filters", phir trainer / campus /
  slot / batch ek saath badlein. Audit log me entry banti hai.
- **Dashboard**: Capstone aur Batch selector; Pass / Fail / Absent / Pending cards par click karne se Students page
  usi filter ke saath khulta hai.
- **Import**: Capstone column (ya dropdown se sab rows ek capstone), Trainer optional (na mile to Unassigned),
  aur purane months ke liye Viva / Project / Result columns.
  Template: `Roll,Name,Capstone,TrainerID,CampusID,SlotID,BatchID,Viva,Project,Result,Feedback`
- **Student detail**: us student ke saare capstones ki list.

## Dhyan rakhein
- Duplicate check roll + capstone par hota hai: Roll 101 Capstone 1 aur Capstone 3 dono ho sakte hain.
- Purani results sirf Result (Pass/Fail) ke saath import ho to marks "—" dikhte hain.
- Agar kisi filter par "needs index" error aaye to error me diya link khol kar index bana lein.
- `src/Portal.jsx` purani unused copy hai; app `src/pages/Portal.jsx` use karti hai.

---

# MCQ Tests (naya)

## Ek-baar ka setup
1. Firebase Console → Authentication → Sign-in method → **Anonymous → Enable** (students bina portal account ke test dete hain).
2. `npm install` (naye packages: `mammoth` Word ke liye, `pdfjs-dist` PDF ke liye).
3. Rules dobara deploy: `npx firebase deploy --project YOUR_PROJECT_ID --only firestore:rules,firestore:indexes`
4. Rebuild aur deploy.

## Admin workflow (sidebar → MCQ Tests)
1. **New test**: title, duration, marks/question, pass %, violations limit, shuffle questions, shuffle answers,
   opens/closes time, aur roster filter (Capstone / Batch / Campus / Slot). Save karein.
2. **Questions**: manually add karein, ya `.txt` / `.docx` / `.pdf` upload karein, ya Notepad se paste karein.
   Format:
   ```
   1. Question text?
   A) option
   B) option
   C) option
   D) option
   Answer: B
   ```
   Preview me jin questions ka answer missing ho wo dropdown se choose ho jata hai.
3. **Roster**: "Build / refresh roster" dabayein. Portal me maujood students (filter ke mutabiq) hi test de sakte hain.
4. Settings me **Published** tick karke Save karein, phir **Student link** copy karke share karein
   (`https://your-site/#take?t=...`).
5. **Results**: har student ka score (secret keys se admin side par grade hota hai), violations, CSV export,
   aur "Allow retake".

## Student ka experience
Link kholna → Name + Roll Number (portal ke record se match hona zaroori) → Start → fullscreen test, timer,
question navigator, autosave. Refresh karne par wahi questions/shuffle aur bacha hua waqt wapas aata hai.

## Screen blocking aur timer: kya hota hai aur kya nahi
- Fullscreen se nikalna, tab/window badalna, copy/paste/cut, right-click, F12 / Ctrl+U / Ctrl+Shift+I / PrintScreen
  par violation count hota hai; test screen ek overlay se block ho jati hai jab tak student fullscreen me wapas na aaye;
  limit poori hone par test khud submit.
- Timer ka **asal enforcement server (Firestore rules) par hai**: deadline ke baad submit/answers reject hote hain.
  Display timer student ke device ki clock par chalta hai.
- **Browser kisi bhi tarah screenshot, doosra phone/device ya OS-level tools ko nahi rok sakta.**
  Ye measures casual cheating rokte hain; high-stakes exam me invigilator bhi rakhein.
- Free (Spark) plan par answers ki checking browser me hoti hai. Isliye "Show score to student" OFF rakhne par
  correct answers student ke browser tak bilkul nahi jate (recommended). ON karne par sirf answer-hashes jate hain,
  jo koi technical student crack kar sakta hai. Pakki security chahiye to Cloud Functions (Blaze plan) par grading le jayein.
- Ek Roll Number ka ek hi attempt: doosre device se dobara try karne par block. Retake ke liye admin "Allow retake" use kare.
