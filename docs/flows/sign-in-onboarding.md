# Sign-up, log-in and onboarding: the flow as it runs in production

_**Fix note (29 Nov 2026):** between the 27 Nov build and this fix, a new member went from the emailed code straight to Today and skipped the password, username and old-account steps (ONB-9). The diagrams show the intended flow, which the fix restores.

_Read from the code on 29 Nov 2026 (`alli-app` `main` @ `9e2484e`, `ALLIAPP-Current` `main` @ `d194acb`). This is the
"before" for any change to the sequence. It says what happens, not what should happen. Requirement IDs
(ONB-, AUTH-) are in [`../project-spec.md`](../project-spec.md); a changed flow changes those lines first._

How to read it: green boxes are screens, yellow diamonds are decisions the system makes (the condition is on the arrow),
red boxes are refusals, blue boxes are where a step ends. Both diagrams are Mermaid: GitHub draws them, and the text can
be pasted into FigJam or mermaid.live.

## 1. From the first visit to a signed-in session

```mermaid
flowchart TD
  classDef screen fill:#e8f5e9,stroke:#2e7d32,color:#111
  classDef decide fill:#fff8e1,stroke:#f9a825,color:#111
  classDef bad fill:#ffebee,stroke:#c62828,color:#111
  classDef done fill:#e3f2fd,stroke:#1565c0,color:#111

  OPEN["Opens alliapp.io<br/>(address /)"] --> SESS{"Session found?"}:::decide
  SESS -- "yes" --> TODAY["Today (home)"]:::done
  SESS -- "no" --> WEL["FRONT PAGE /welcome<br/>buttons: Sign up, Log in"]:::screen
  INV["Invite link /r/username<br/>(code is held until sign-in)"] --> SU
  WEL -- "Sign up" --> SU
  WEL -- "Log in" --> LI

  SU["CREATE AN ACCOUNT (mode signup)<br/>email field, Send me a code<br/>Continue with Google<br/>shows 'Invited by @name' if a link was used"]:::screen
  LI["LOG IN (mode signin)<br/>email + password fields, Log in<br/>'Forgot or no password? Email me a code'<br/>Continue with Google"]:::screen
  SU <-- "switch link" --> LI

  SU -- "Send me a code" --> CODE
  LI -- "Forgot or no password" --> CODE
  LI -- "Log in" --> START{"Does this email have a password?<br/>POST /auth/start"}:::decide
  START -- "yes" --> PW{"Password right?"}:::decide
  START -- "no: new email, no password yet, or staff" --> SENT["Code is emailed<br/>toast: 'no password yet, we emailed a code'"] --> CODE
  PW -- "right" --> SIGNEDIN
  PW -- "wrong" --> BADPW["Incorrect password<br/>5 wrong in a row = password login locked 15 min<br/>the emailed code still works"]:::bad
  BADPW --> LI
  PW -- "account suspended" --> SUSP["This account is suspended. Contact support."]:::bad

  CODE["ENTER THE CODE<br/>6 digits, paste fills all, resend after 60 s<br/>code valid 10 min, max 5 codes/hour/address"]:::screen --> VER{"Code right?"}:::decide
  VER -- "wrong (5 tries per code)" --> CODE
  VER -- "expired / too many tries" --> EXP["Code expired. Request a new one."]:::bad --> CODE
  VER -- "right, account exists" --> SUSPQ{"Suspended?"}:::decide
  SUSPQ -- "yes" --> SUSP
  SUSPQ -- "no" --> SIGNEDIN
  VER -- "right, no account yet" --> INVQ{"Sponsor for this sign-up"}:::decide
  INVQ -- "invite link with a real username" --> MAKE["Account created under that sponsor<br/>+ free run cycle"]:::done
  INVQ -- "no link, invite-only is OFF" --> MAKE2["Account created under the DEFAULT sponsor<br/>(Settings, Default sponsor) + free run cycle"]:::done
  INVQ -- "no link, invite-only is ON" --> NOINV["Sign-up is by invitation only.<br/>Open the invite link you were given."]:::bad
  MAKE --> SIGNEDIN
  MAKE2 --> SIGNEDIN

  SU -- "Continue with Google" --> G["Google consent (browser)<br/>/api/auth/google, then back"]
  LI -- "Continue with Google" --> G
  G --> GQ{"Google result"}:::decide
  GQ -- "email already has an account" --> SIGNEDIN
  GQ -- "new email" --> INVQ
  GQ -- "staff account / suspended / email linked to another Google / invite needed / cancelled" --> GFAIL["Back to Log in with a message (?e=...)"]:::bad
  GFAIL --> LI

  SIGNEDIN["SIGNED IN (session started)"]:::done --> ONB["Onboarding steps: diagram 2"]
```

## 2. Onboarding steps after signing in

The root layout decides the next screen from flags the server returns, in this fixed order: password, username,
old-account question, Today.

```mermaid
flowchart TD
  classDef screen fill:#e8f5e9,stroke:#2e7d32,color:#111
  classDef decide fill:#fff8e1,stroke:#f9a825,color:#111
  classDef done fill:#e3f2fd,stroke:#1565c0,color:#111

  IN["Signed in just now<br/>(code, password or Google)"]:::done --> P{"Signed in by emailed code<br/>AND the account has no password?"}:::decide
  P -- "yes" --> SP["CHOOSE A PASSWORD /account/set-password<br/>8 to 128 chars, a letter and a number,<br/>not common or repeated, not part of your email<br/>button: Later (skip)"]:::screen
  P -- "no (password login, Google, or already has one)" --> U
  SP -- "Save" --> U
  SP -- "Later" --> U
  U{"Has a username?"}:::decide
  U -- "no" --> UN["CHOOSE A USERNAME /onboarding/username<br/>it becomes the invite link and QR code<br/>letters, numbers, underscore, max 20, unique, set once<br/>(no skip)"]:::screen
  U -- "yes" --> L
  UN -- "Save username" --> L
  L{"Old-account question not answered yet?<br/>(never asked, not staff, no old account moved)"}:::decide
  L -- "yes" --> LG["WERE YOU AN AURA RUN MEMBER? /onboarding/legacy<br/>same email: Move it to this account<br/>different email: send details to staff<br/>Skip / No, I am new = closed for good"]:::screen
  L -- "no" --> T
  LG -- "Move / Ask staff / Skip / I am new" --> T
  T["TODAY (home)"]:::done

  REOPEN["Opens the site later, already signed in"]:::done --> UQ{"Has a username?"}:::decide
  UQ -- "no" --> UN
  UQ -- "yes" --> T
  LATER["Steps that were skipped can be done later"]:::done --> A1["Account, Password<br/>(needs a recent emailed-code sign-in)"]
  LATER --> A2["Account, Old AURA RUN account"]
```

## 3. Conditions and limits (so they can be named on the wireframe)

| Condition | What decides it | Where |
|---|---|---|
| Signed in or not | Session cookie (web) or stored token (phone) | `app/index.tsx`, `restoreLiveSession` |
| Password screen or code screen | The account has a password (`/auth/start`) | `startSignIn` |
| Sponsor of a new account | Invite link username, else (invite-only off) the **default sponsor**, else none | `sponsorForSignup` |
| Invite-only sign-up | Setting `referralRequired` | Settings in the back office |
| Code | 6 digits, valid 10 min, 5 tries per code, 60 s before resend, 5 codes per hour per address | `LOGIN_CODE_MINUTES`, `LOGIN_CODES_PER_HOUR`, `RESEND_SECONDS` |
| Password lock | 5 wrong in a row, 15 min; the code still works; staff can unlock | `passwordLogin` |
| Password rules | 8 to 128 chars, a letter and a number, not common or repeated, not the email name | `passwordProblem()` |
| Password step shown | Code sign-in and no password yet; **Later** skips it, and it comes back at the next code sign-in | `needsPassword` |
| Username step shown | No username; cannot be skipped | `needsUsername` |
| Old-account question | Not asked before, not staff, no old account claimed; asked once | `legacyPrompt`, `legacy_prompted_at` |
| Free run cycle | Given to every new account (setting, 0 = off) | `grantSignupRunCycles` |
| Maintenance mode | Everyone except staff gets "503 maintenance" on every request | `src/app.js` |
| Staff | Sign in with a password or code, **never Google**; every staff sign-in is logged | `googleSignIn`, `staff.signin` |
| Wallet at sign-up | None. The deposit address is made for the member | `WAL-L1` |

## 4. Things this shows that a wireframe might not expect

1. **"Log in" with an email that has no account creates one.** `/auth/start` sends a code to any address without a
   password, and entering the code creates the account. Sign-up and log-in are the same door; only the screen differs.
   The sponsor then comes from a held invite link or the default sponsor.
2. **Forgot password does not ask for a new password.** A member who already has a password and signs in by emailed
   code goes straight to Today (`needsPassword` is false, because a password exists). They change it in
   Account, Password. The "choose a password" screen only appears for accounts with none (or after staff **Reset password**).
3. **The username step cannot be skipped, the password and old-account steps can.**
4. **Password login and Google do not show the password step.** Only a code sign-in does.
5. **The old-account question shows after any sign-in** (code, password or Google) if it has never been asked, not only
   after sign-up.
6. **Google never reaches the invite screen on failure:** a new Google email with invite-only on goes back to Log in
   with an error, not to a page explaining that an invite is needed.
7. **A member with no username is held on the username step every time they open the site**, until they choose one.
8. **An invite link is held in memory only.** If the visitor closes the tab and returns later without the link, they get
   the default sponsor.

## 5. Not covered here (ask if the wireframe touches them)

Staff sign-in to the back office (`admin.allicoin.io`), the phone app's token exchange for Google
(`/auth/app/exchange`), and the member-to-member transfer screen.
