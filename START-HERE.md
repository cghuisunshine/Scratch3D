# PenForm Costume Studio

Extract the ZIP and open index.html in a modern desktop browser. For GitHub Pages, upload the extracted files together in the publishing folder with index.html at its root. No build step is required. Conversion runs in your browser.

## Try a train

Choose **Thomas** under **Try a sample** or import the supplied Thomas.sb3. Drag to inspect the freestanding train from all sides, including underneath. Use **Longest side** to scale the entire model. The default length is 80 mm. The six wheels and connecting rods are fixed. **Download STL** exports one solid without preview colours. Check supports under the chassis, roof and buffers in your slicer.

The train is a hand-built preset based on Thomas V2 and Wheels V2. Its width and unseen surfaces are estimates. To make a flat-backed version, choose **Costume relief** under **Thomas model**, then open **Costume studio**. Edits to the layers apply only to the relief.

With Thomas selected, **Get sample .sb3** downloads the original Scratch project. **Try costume studio** still opens the simpler yard locomotive.

The page uses thomas.js for the original costume artwork and train-mesh.js for the solid. Keep both alongside index.html. To rebuild the artwork from Thomas.sb3, run `python3 build-thomas.py`. The preset matches the two original V2 costume asset IDs in editor.js. To change the solid, edit build-train.py and run it with manifold3d 4, numpy and trimesh installed.

## What the model represents

Use SVG or PNG artwork, or select saved sprite costumes from a Scratch project. Combine up to eight parts. Silhouettes have uniform thickness. Reliefs use shading to vary the height. Saved costumes can be individual pieces or slices. The studio does not replay the animation or infer the invisible sides of an object. For drawings made with the Scratch Pen, use the separate Pen workflow.

Ten backed models from Scratch projects 888302188, 1065961608 and 534467955 passed software checks for closed geometry, consistent face orientation and positive volume. No physical print has been verified. The Thomas example includes the supplied Thomas.sb3 and its costume artwork.
