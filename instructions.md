# Wavelog

## Documentation

- [Wavelog User Guide](https://github.com/wavelog/wavelog_docs/tree/master/docs/user-guide) — logging, awards, contesting, QSL, and integrations with WSJT-X, rig control and callbooks.
- [Wavelog Troubleshooting](https://github.com/wavelog/wavelog_docs/tree/master/docs/troubleshooting) — fixes for ADIF imports, LoTW signing and real-time uploads.

## What you get on StartOS

- **Web Interface**: your logbook, and the API that logging and rig control software sends contacts and frequencies to.
- Your log, uploads and QSL images stay on your server and are included in your backups.

## Getting set up

1. Run **Create Admin Account**. Enter your username, email, callsign, grid square, city, DXCC entity and time zone. Copy the password it shows and keep it somewhere safe.
2. Start the service. The first start takes a minute or two while Wavelog sets up its database and downloads the DXCC country data.
3. Run **Set Primary URL** and pick the address you will use Wavelog at, if you haven't already. Wavelog puts it in its links and in the API addresses it shows you.
4. Open the **Web Interface** and sign in.
5. In Wavelog, open **Station Setup** from the account menu, check your first station location and add its other details, such as its CQ and ITU zones.

## Using Wavelog

### Web interface

Everything in Wavelog's own menus works as described in its user guide: logging, imports, awards, LoTW and eQSL, and its admin settings. To get email out of Wavelog (for example password-reset links), set up outgoing mail in Wavelog's admin settings.

### Connecting logging and rig control software

In Wavelog, create an API key under **API Keys** in the account menu. Give the programs the address you chose in **Set Primary URL**, without a trailing slash or path. WaveLogGate links WSJT-X, JTDX and FLRig to Wavelog; the user guide's integrations pages cover it and other programs.

### Actions

- **Create Admin Account**: sets up your first account and station before the first start. Once Wavelog is set up, it no longer appears.
- **Reset Password**: gives an account a new random password, if someone is locked out. Wavelog must be running. The old password stops working right away. You can also change your password in Wavelog under your account.
- **Set Primary URL**: chooses the address Wavelog uses in its links and API addresses. Saving restarts Wavelog.
- **Callbook Lookup**: turns on callsign lookups while you log, which fill in name, QTH and locator. Enable QRZ.com, HamQTH, QRZCQ.com or QRZ.ru with your login, or QRZCALL.EU with an access token. If you enable several, they are tried in that order. Saving restarts Wavelog.

### Privacy when published through a tunnel

Wavelog contacts Club Log, your callbooks and the services you upload to (LoTW, eQSL, QRZ.com, Club Log, HRDLog) itself, so they see your server's address. If you publish Wavelog through a tunnel to keep your home IP private, send the service's outbound traffic through that tunnel too. If you use a tunnel for another reason, there is nothing to change.
