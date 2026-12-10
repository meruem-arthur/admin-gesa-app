# Multiple admins: one-time setup

The code supports a **super admin** (you) and **admins**. Three things must be done outside the code
for it to work and to be secure. Do them in this order.

## 1. Mark yourself as super admin
Firebase console → Firestore Database → `admins` collection → open **your** document
(the one whose ID is your user UID) → **Add field**:

    role   (string)   super

Without this, nobody is super admin and the Admins page won't show.

## 2. Give the server function its key
1. Firebase console → ⚙ Project settings → **Service accounts** → **Generate new private key**.
   A `.json` file downloads. Keep it secret; never commit it.
2. Vercel → your admin project → Settings → **Environment Variables** → add
   `FIREBASE_SERVICE_ACCOUNT` = the **entire contents** of that JSON file (all environments).
3. Redeploy the admin project.

## 3. Update the Firestore security rules (this is what actually enforces everything)
Hiding a button in the page is not security. The rules are. In Firebase console → Firestore →
**Rules**, add these helpers inside `match /databases/{database}/documents { ... }`:

```
function adminRec() {
  return get(/databases/$(database)/documents/admins/$(request.auth.uid)).data;
}
// signed in, has an admin record, and not disabled
function isAdmin() {
  return request.auth != null
    && exists(/databases/$(database)/documents/admins/$(request.auth.uid))
    && adminRec().get('disabled', false) != true;
}
function isSuper() {
  return isAdmin() && adminRec().get('role', 'admin') == 'super';
}

match /admins/{adminId} {
  allow get:  if request.auth != null && request.auth.uid == adminId;  // read own record
  allow list: if isSuper();
  allow write: if false;   // only the server function (Admin SDK) changes admins
}
```

Then, everywhere your existing rules check admin status (for example
`exists(/databases/$(database)/documents/admins/$(request.auth.uid))`), replace that check with
`isAdmin()`. That is what makes a disabled admin lose access immediately.

## Using it
- Log in as yourself → sidebar → **Admins** → add name, email, temporary password.
- Give them the email + temporary password; they change it in **My Profile**.
- **Disable** locks them out at once. **Delete** only appears after they're disabled.
- Other admins don't see the Admins page, and the server refuses their requests even if they try.

## Innovation Fair page (sidebar → Innovation Fair)
Shows the Geomatic Innovation Fair registrations (list, search, filter, export CSV, delete). It reads the
fair's Postgres database through `api/fair-registrations.js`, and only signed-in, active admins can use it.

Add one more Vercel environment variable to this admin project, then redeploy:

    FAIR_DATABASE_URL = the same connection string the fair registration site uses as DATABASE_URL
