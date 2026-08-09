# Git Setup — Run These Commands Once

Open a terminal (PowerShell or Command Prompt) in `C:\Users\17038\Downloads\novapay-checkout-guard\` and run:

```powershell
# 1. Initialize repo
git init
git branch -m main

# 2. Set your identity
git config user.name "Aarohi Agarwal"
git config user.email "aarohi.95@gmail.com"

# 3. Stage everything
git add .

# 5. Verify nothing sensitive is staged (should show empty / no .env or .json data files)
git status | Select-String "\.env|transactions\.json|users\.json"

# 6. Initial commit
git commit -m "feat: NovaPay Checkout Guard v1.0.0 — 5-tier async fraud detection capstone"

# 7. Tag the capstone release
git tag -a v1.0.0-capstone -m "Westcliff University MSIT Capstone 2026 — Aarohi Agarwal"

# 8. (Optional) Push to GitHub
# git remote add origin https://github.com/YOUR_USERNAME/novapay-checkout-guard.git
# git push -u origin main
# git push origin v1.0.0-capstone
```

## Verify the tag was created

```powershell
git tag -l
git show v1.0.0-capstone
```
