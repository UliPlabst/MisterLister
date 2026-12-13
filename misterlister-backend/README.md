# Upload
- `dotnet publish -c Release -r linux-x64 --self-contained`
- `wsl -d Ubuntu rsync -avz ./MisterLister/bin/Release/net8.0/linux-x64/publish/ root@91.99.173.216:/home/root/misterlister/publish`
- `chmod +x /home/root/misterlister/publish/MisterLister`

# Push notifications
VAPID keys are generated on first start and stored in `vapid.json` next to `config.json` (keep this file, it is git-ignored).
Optionally set `Vapid.Subject` (a `mailto:` address or https URL, required by Apple's push service), `Vapid.PublicKey` and `Vapid.PrivateKey` in `config.json`.
