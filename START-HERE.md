# PenForm Costume Studio

Extract the ZIP and open index.html in a modern desktop browser. For GitHub Pages, upload the extracted files together in the publishing folder with index.html at its root. No build step is required. Conversion runs in your browser.

## Try a train

Under **Try a sample**, choose **Thomas**. Costume studio opens with the standard Thomas V2 body and Wheels V2 aligned on separate layers. Select a layer to change its costume or position. Choose **Build 3D model** to preview the result. The backing plate starts enabled to join loose pieces. Download the STL and check the layer preview in your slicer before printing.

With Thomas selected, **Get sample .sb3** downloads the original Scratch project. **Try costume studio** still opens the simpler yard locomotive.

If you replace Thomas.sb3, run `python3 build-thomas.py` to refresh the offline costume bundle in thomas.js. Keep both files alongside index.html.

## What the model represents

Use SVG or PNG artwork, or select saved sprite costumes from a Scratch project. Combine up to eight parts. Silhouettes have uniform thickness. Reliefs use shading to vary the height. Saved costumes can be individual pieces or slices. The studio does not replay the animation or infer the invisible sides of an object. For drawings made with the Scratch Pen, use the separate Pen workflow.

Ten backed models from Scratch projects 888302188, 1065961608 and 534467955 passed software checks for closed geometry, consistent face orientation and positive volume. No physical print has been verified. The Thomas example includes the supplied Thomas.sb3 and its costume artwork.
