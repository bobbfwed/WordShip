# WordShip

WordShip is a space arcade game that helps young children practice their reading words. The game says a word out loud, and the child flies a little pixel-art ship to collect the matching word, then blasts the alien drones that show up. Parents add this week's words, and the game keeps track of which ones need more practice.

**[▶ Play WordShip](https://wordship-91.web.app/)** — it runs in the browser on phones, tablets and computers, and can be [installed like an app](#install-it-on-a-phone-or-computer).

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/hangar.png" width="240" alt="The hangar, with the child's ship and the Play and Build buttons"><br>The hangar</td>
    <td align="center"><img src="docs/screenshots/words.png" width="240" alt="A word mission showing four word choices to fly to"><br>Listen and collect the word</td>
    <td align="center"><img src="docs/screenshots/battle.png" width="240" alt="A battle against pixel-art alien drones"><br>Battle after each answer</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/math.png" width="240" alt="A math question with counting shapes and four number choices"><br>Math with counting shapes</td>
    <td align="center"><img src="docs/screenshots/builder.png" width="240" alt="The ship builder with part categories and unlockable hulls"><br>Build and customize your ship</td>
    <td align="center"><img src="docs/screenshots/parent.png" width="240" alt="The Parent area, pasting this week's words"><br>Parents paste in this week's words</td>
  </tr>
</table>

## What's in it

- **Word missions:** hear a word, find it, fly to it. New words are taught first, then come back with more choices as your child gets them right.
- **Math, spelling and letter sounds:** add simple addition and subtraction (with counting shapes), typed spelling, or letter-sound practice using recordings you approve.
- **Rewards that keep kids coming back:** every answer earns an Adventure Star, and a separate Salvage Run earns Salvage. Both unlock new weapons, maps, powers and ship parts.
- **A parent area:** paste in word lists, set how many questions a mission has, see per-session reports for each child, and lock the game on a phone.
- **Several children:** each child gets their own profile, words, progress and ship.

## Install it on a phone or computer

Open **https://wordship-91.web.app/**, then:

- **Android (Chrome):** tap the **⋮** menu, then **Add to home screen** or **Install app**.
- **iPhone or iPad (Safari):** tap **Share**, then **Add to Home Screen**. (WordShip hasn't been tested on a real iPhone yet.)
- **Computer (Chrome or Edge):** choose the install icon in the address bar, or **Install app** in the browser menu.

Once installed, WordShip opens like any other app and works offline. The gear icon → **App** shows whether it's installed and checks for updates.

## Getting started (parents)

1. **Open the Parent area:** hold the person icon at the top right for three seconds.
2. **Add words:** open **Words**, paste this week's words (one per line) and tap **Add previewed words**. Each word is read aloud so you can check it.
3. **Set up the pilot:** under **Device and pilot settings**, set your child's pilot name and listen to the narrator sample.
4. **Set up missions:** under **Missions**, choose the subjects and how many questions each mission has.
5. **Play:** go back to the hangar and tap **Play**.

On a phone, tap the person icon once and then the padlock to set a four-digit play lock, so your child can't leave the game. The [parent guide](docs/PARENT_GUIDE.md) explains every setting in detail.

## Your child's data

Progress is saved in the browser on your device. No account is needed, and there are no ads. If you want progress on more than one device, a parent can sign in with Google under **Cloud sync**. Only the parent's account can read that family's data. You can also export a full backup file from **Backups and transfer**.

## Changelog

**December 6, 2026:** WordShip has a new, natural-sounding narrator that sounds the same on every computer and phone. It says over 1,500 early-reader words, every mission instruction and every math question, so most words no longer depend on the device's own voice. On phones, short words like "what" and "black" no longer break across two lines when four choices are shown. WordShip is also now openly licensed for noncommercial use (see [License](#license)).

**October 31, 2026:** Every mission now ends with a boss battle and gold Salvage to collect. Parents can lock the game on a phone with a four-digit code, and the Parent area is tidied into short sections that fit on one screen.

**October 19, 2026:** Adding words is quicker. New words are approved automatically and read aloud as soon as you add them, and you can flag any that sound wrong.

**October 18, 2026:** Ship parts can be swiped through in the builder, and battles after each answer last a second longer. The app updates more reliably, cloud sync recovers better from a bad connection, the Android Back button behaves sensibly, and parents get a **Practice pace** view. The whole app now keeps a phone-shaped layout on every screen.

**October 15, 2026:** Much better on phones: smoother touch steering, a working phone keyboard for spelling, simpler child screens and easier Parent access. Getting hit now shows a shield flash, with optional screen shake.

**October 14, 2026:** WordShip can be installed as an app and works offline. Parents can sign in with Google to sync progress between devices. A big expansion added 24 weapons, 14 maps, 10 special powers and dozens of new ship parts.

**October 12, 2026:** Small fixes: steering keeps working between questions, the spelling timer resets after every letter, and the button that saves mission settings is easier to find.

**October 11, 2026:** A huge update: math, letter sounds and spelling practice; missions based on question count instead of time; profiles for several children, each with their own reports and picture; two reward tracks and a ship builder; backups. Words now come up based on what your child needs to practice, and teaching and Help speak more slowly.

**October 10, 2026:** First playable version. Hear a word, fly to it and collect it, then battle drones. Parents can add words and check how each one is pronounced.

## For developers

See the [development guide](docs/DEVELOPMENT.md) for setup, tests, builds and the code layout, and the [game design](Wordship_Game_Design.md) for the full specification.

## License

Copyright 2026 Brandon Nimon. WordShip is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE.md), in every version and every commit of this repository. Anyone may play it, change it, share it and build on it for any noncommercial purpose. Only the copyright holder may sell it or use it commercially. Anyone who passes on any part of it must include the license and its "Required Notice" line, which credits the original author.
