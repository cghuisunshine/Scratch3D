# PenForm Costume Studio

Extract the ZIP and open index.html in a modern desktop browser. For GitHub Pages, upload the extracted files together in the publishing folder with index.html at its root. No build step is required. Conversion runs in your browser.

## Build a model from artwork

Choose **Import project** and open an SB3, SVG or PNG. Pen drawings still open in the Pen workflow. For other projects **Smart 3D** estimates a solid from the current costumes of up to eight nearby sprites. It skips stage backdrops and thumbnails. Use **Costume studio** to change the selection, align layers, or remove a white background. Use **Build 3D model** to recalculate the parts. Rebuilding replaces component edits.

Compare **Artwork** with **3D model**. Drag to rotate. Open **Edit components**, select a part to highlight it in amber, adjust its shape, dimensions, position or rotation, then choose **Apply edits**. Use **Reset part** to restore that estimate. X points right, Y runs into the image, and Z points up. Mirroring repeats the part at the opposite Y offset. Dimensions use a 100-unit drawing. **Longest side** scales the final model in millimetres.

Smart 3D uses local colour and outline analysis. It estimates unseen sides using symmetry, recognises simple shapes and paired wheels, and can approximate a locomotive from its side profile. Complex scenes, fine features, gradients and overlapping objects can produce inaccurate parts. Parts that overlap are combined. Check the warnings for separate surfaces, adjust positions to join loose pieces, and check the STL in a slicer. The mesh budget is 250,000 triangles. Choose **Relief from dark areas** or **Flat silhouette** in Costume studio for flat-backed work.

## Try a train

Choose **Thomas** under **Try a sample** to open the hand-built preset. Import the supplied Thomas.sb3 to start in Smart 3D. Switch between these interpretations and **Costume relief** using **Thomas model**. Drag to inspect the freestanding train from all sides, including underneath. Use **Longest side** to scale the entire model. The default length is 80 mm. The six wheels and connecting rods are fixed. **Download STL** exports one solid without preview colours. Check supports under the chassis, roof and buffers in your slicer.

The freestanding preset is based on Thomas V2 and Wheels V2. Its width and unseen surfaces are estimates. To make a flat-backed version, choose **Costume relief** under **Thomas model**, then open **Costume studio**. Changes to layers and generated components leave the hand-built preset unchanged.

With Thomas selected, **Get sample .sb3** downloads the original Scratch project. **Try costume studio** still opens the simpler yard locomotive.

The page uses thomas.js for the original costume artwork and train-mesh.js for the solid. Keep both alongside index.html. To rebuild the artwork from Thomas.sb3, run `python3 build-thomas.py`. The preset matches the two original V2 costume asset IDs in editor.js. To change the solid, edit build-train.py and run it with manifold3d 4, numpy and trimesh installed.

## What the model represents

Use SVG or PNG artwork, or select saved sprite costumes from a Scratch project. Combine up to eight parts. Silhouettes have uniform thickness. Reliefs use shading to vary the height. Saved costumes can be individual pieces or slices. The studio reads saved artwork. It does not replay animation. Smart 3D estimates depth, while relief and silhouette use a flat back. For drawings made with the Scratch Pen, use the separate Pen workflow.

Ten backed models from Scratch projects 888302188, 1065961608 and 534467955 passed software checks for closed geometry, consistent face orientation and positive volume. No physical print has been verified. The Thomas example includes the supplied Thomas.sb3 and its costume artwork.
