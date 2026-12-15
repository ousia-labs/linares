# Linares app studies

From the repository root, with the root npm dependencies installed, run

```sh
./node_modules/.bin/vite video --host 127.0.0.1 --port 4179 --strictPort
```

Open [the three studies](http://127.0.0.1:4179/app/), [Charcoal in light and dark modes](http://127.0.0.1:4179/app/?style=charcoal) or [the piece sets](http://127.0.0.1:4179/app/#pieces). The menu beside Linares switches between comparisons. The previews share one position, variation and board color. On a smaller screen, select a style or mode above the preview.

- [**Positions**](http://127.0.0.1:4179/app/?style=charcoal#positions) shows boards and titles. Swipe across the player colours and five most recent custom tags to filter the collection. Tap **+** beside the tags to see all used tags and **−** to collapse them. Positions must match every selected tag.
- [**Settings**](http://127.0.0.1:4179/app/?style=charcoal#settings) opens from the gear on Positions, Chat and Analysis. Choose a board colour from the illustrated samples. Language changes the settings sheet, collection filters, player tags and turn labels. Sample conversations stay in English. The model list and ChatGPT connection are simulated. The mobile app follows device appearance, so use the studio controls to compare light and dark.
- [**New position**](http://127.0.0.1:4179/app/?style=charcoal#new-position) opens with the plus button at the bottom. The camera and library use sample boards. Both lead into [**Recognizing position**](http://127.0.0.1:4179/app/?style=charcoal#processing), a 3.6-second simulation.
- [**Review position**](http://127.0.0.1:4179/app/?style=charcoal#review) opens on the camera example. Use **Show photo** to check the circled square, then pick the white knight on f3. Tap another square to change it, drag pieces to move them, or rotate the board in quarter turns. Undo also restores uncertain squares. The other library samples start with all squares recognized.
- Choose whose turn it is. [**Castling**](http://127.0.0.1:4179/app/?style=charcoal#castling) highlights only rooks that could still have rights. Choose **Keep all** or **No castling**, or tap individual rooks before confirming. One possible rook gets a yes/no question. With no candidates the question is skipped.
- The last move question appears only for a possible en passant capture. Check the answers and board orientation together, then confirm to add a title and tags. The review uses the app's board orientation and FEN logic. The side at the bottom determines the initial player tag.
- [**Set up position**](http://127.0.0.1:4179/app/?style=charcoal#setup) starts on the opening board. **Play moves** keeps the turn hidden and saves it automatically with the selected position. **Place pieces** shows a turn label you can tap to switch sides. Flipping the board sets your player tag independently.
- [**Place pieces**](http://127.0.0.1:4179/app/?style=charcoal#place-pieces) lets you edit the current position. Select a piece and tap empty squares to place it. Tap any occupied square to remove its piece. **Clear** empties the board and becomes **Reset**, which restores the opening position. You can undo both steps.
- **Play moves** uses the position you just built if it is playable. Otherwise it returns to your last playable position. The **Draft** label marks an unfinished board that you can resume in **Place pieces** while the setup sheet is open. Each mode keeps its own undo history.
- **Paste FEN** previews a standard six-field FEN. **Load position** keeps it on the board for further edits or play. **Cancel** restores the previous position. Choose **Continue** to name, tag and save the current position in the preview.
- [**Edit position**](http://127.0.0.1:4179/app/?style=charcoal#edit-position) opens on a half-second hold, right-click or Shift+F10. Rename a position and add or remove tags. White and Black are optional player tags. Changing them leaves the turn and board orientation intact. Close with the cross, Escape, a tap outside or a downward swipe on the handle.
- [**Chat**](http://127.0.0.1:4179/app/?style=charcoal#chat) uses sample conversations and a local message field. Tap the board to explore from the start, or tap the moves in a reply to open that variation.
- [**Analysis**](http://127.0.0.1:4179/app/?style=charcoal#analysis) supports playing moves, stepping through a line, and saving variations for the current position. Use the top arrow to return to Chat.
- [**Explore the starting position**](http://127.0.0.1:4179/app/?style=charcoal#explore) opens the same view as tapping the board in Chat. The lightbulb above the board toggles the example move. Hints and Arasan evaluations are available only for sample positions.
- [**Variations**](http://127.0.0.1:4179/app/?style=charcoal#variations) opens the Italian Game after 4. g4 with two saved examples. Tap a line to reopen it at the start, or tap its bin to review and confirm deletion. Longer lines and the saved list scroll independently of the board.
- **Pieces** shows the artwork on both backgrounds. Switch the two ranks at the bottom between White and Black.

This is a local visual prototype. It uses no account, chat service, camera, recognition model or saved app data. Choices last until the page reloads. The four sample photos are local Three.js renders of the positions in `positions.js`. The standalone `renderPhotos()` function in `render-photos.js` produces the four JPEG data URLs in sample order.

The king is a frame from the Linares film at 14.5 seconds. The charcoal knight and paper grain come from the film studies in `../assets`. The three sets of paths in `pieces.js` are drawn for this prototype. Sketchbook uses [Caveat](https://fontsource.org/fonts/caveat) under the [SIL Open Font License](type/OFL.txt).
