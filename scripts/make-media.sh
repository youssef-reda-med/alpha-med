#!/usr/bin/env bash
# Generates the sample media that ships with the seed data:
#   media/videos/*.mp4   short placeholder lecture clips
#   media/pdfs/*.pdf     lecture-note handouts
#   public/icons/*.png   PWA / favicon icons
# Replace the clips and PDFs with your real lecture files; the seed data
# points at these file names, so keep the names or re-seed (npm run reset).
set -euo pipefail
cd "$(dirname "$0")/.."
FONT=${FONT:-/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf}
mkdir -p media/videos media/pdfs public/icons /tmp/nabd-media

# ---------------------------------------------------------------- icons
# The mark lives in src/brand.js; rasterise it here so the PNG icons and the
# in-app SVG can never drift apart.
node -e "process.stdout.write(require('./src/brand').logo(512,{id:'g'}))" > /tmp/nabd-media/icon.svg
magick -background none -density 384 /tmp/nabd-media/icon.svg -resize 512x512 public/icons/icon-512.png
magick -background none -density 384 /tmp/nabd-media/icon.svg -resize 192x192 public/icons/icon-192.png
magick -background none -density 384 /tmp/nabd-media/icon.svg -resize 180x180 public/icons/apple-touch-icon.png
magick -background none -density 384 /tmp/nabd-media/icon.svg -resize 64x64   public/icons/favicon-64.png

# ---------------------------------------------------------------- videos
# name | line 1 (eyebrow) | line 2 (title) | line 3 (subtitle) | seconds
CLIPS=(
"upper-limb-brachial-plexus|ALPHA MED · ANATOMY|The Brachial Plexus|Roots, trunks, divisions, cords and branches|95"
"upper-limb-axilla|ALPHA MED · ANATOMY|The Axilla & Shoulder Region|Boundaries, contents and clinical correlates|70"
"cardiac-cycle-1|ALPHA MED · PHYSIOLOGY|The Cardiac Cycle — Part 1|Pressure–volume changes through one beat|110"
"ecg-basics|ALPHA MED · PHYSIOLOGY|ECG Basics|Waves, intervals and what each one records|85"
"cell-injury|ALPHA MED · PATHOLOGY|Cell Injury & Adaptation|Reversible injury, apoptosis and necrosis|100"
"ans-intro|ALPHA MED · PHARMACOLOGY|Autonomic Pharmacology — Intro|Receptors, transmitters and drug targets|65"
"epithelium|ALPHA MED · HISTOLOGY|Epithelium — Classification|Simple, stratified and specialised epithelia|75"
"bacteriology-staining|ALPHA MED · MICROBIOLOGY|Bacterial Staining|Gram, Ziehl–Neelsen and special stains|60"
"bio-enzymes|ALPHA MED · BIO|Enzymes: Kinetics & Inhibition|Michaelis-Menten, Km, Vmax and inhibition types|78"
"bio-glycolysis|ALPHA MED · BIO|Glycolysis Step by Step|Ten reactions, three regulated enzymes, net ATP|92"
)
for row in "${CLIPS[@]}"; do
  IFS='|' read -r name l1 l2 l3 dur <<< "$row"
  printf '%s' "$l1" > /tmp/nabd-media/t1.txt
  printf '%s' "$l2" > /tmp/nabd-media/t2.txt
  printf '%s' "$l3" > /tmp/nabd-media/t3.txt
  printf 'ALPHA MED · sample clip' > /tmp/nabd-media/t4.txt
  ffmpeg -loglevel error -y \
    -f lavfi -i "color=c=0x0A1A24:s=1280x720:r=25" \
    -f lavfi -i "anullsrc=r=44100:cl=stereo" -t "$dur" \
    -vf "drawbox=x=0:y=0:w=1280:h=6:color=0x2BB8A3:t=fill,\
drawbox=x=72:y=300:w=64:h=4:color=0x2BB8A3:t=fill,\
drawtext=fontfile=$FONT:textfile=/tmp/nabd-media/t1.txt:fontcolor=0x2BB8A3:fontsize=24:x=72:y=210,\
drawtext=fontfile=$FONT:textfile=/tmp/nabd-media/t2.txt:fontcolor=0xFFFFFF:fontsize=54:x=72:y=330,\
drawtext=fontfile=$FONT:textfile=/tmp/nabd-media/t3.txt:fontcolor=0x9FB3C2:fontsize=30:x=72:y=420,\
drawtext=fontfile=$FONT:textfile=/tmp/nabd-media/t4.txt:fontcolor=0x53687A:fontsize=22:x=72:y=640,\
drawtext=fontfile=$FONT:text='%{pts\:hms}':fontcolor=0x53687A:fontsize=22:x=w-tw-72:y=640" \
    -c:v libx264 -preset veryfast -crf 32 -pix_fmt yuv420p -c:a aac -b:a 32k \
    -movflags +faststart "media/videos/$name.mp4"
  echo "video: $name.mp4 (${dur}s)"
done

# ---------------------------------------------------------------- pdfs
pdf_page () { # $1=outfile $2=eyebrow $3=title $4=body-html
  cat > /tmp/nabd-media/page.html <<HTML
<!doctype html><html><head><meta charset="utf-8"><style>
@page { size: A4; margin: 18mm 16mm; }
body { font-family: "Noto Sans Arabic","Noto Sans",sans-serif; color:#13212c; font-size:11.5pt; line-height:1.62; }
.eyebrow { color:#0b6e69; font-size:9pt; letter-spacing:.14em; text-transform:uppercase; font-weight:700; }
h1 { font-size:24pt; margin:6px 0 2px; letter-spacing:-.02em; }
.rule { height:3px; width:56px; background:#14a39b; margin:14px 0 22px; }
h2 { font-size:13pt; margin:26px 0 8px; color:#0b3b46; }
ul { margin:8px 0 8px 18px; padding:0; }
li { margin:4px 0; }
table { width:100%; border-collapse:collapse; margin:12px 0; font-size:10.5pt; }
th,td { text-align:left; padding:7px 9px; border-bottom:1px solid #dfe6ec; }
th { background:#f2f6f8; font-size:9.5pt; text-transform:uppercase; letter-spacing:.06em; color:#4a5c6b; }
.note { border-left:3px solid #14a39b; background:#f2f8f7; padding:10px 14px; margin:16px 0; font-size:10.5pt; }
.foot { position:fixed; bottom:-8mm; left:0; right:0; color:#8a99a6; font-size:8.5pt; }
code { background:#eef2f5; padding:1px 4px; border-radius:3px; font-size:10pt; }
</style></head><body>
<div class="eyebrow">$2</div><h1>$3</h1><div class="rule"></div>
$4
<div class="foot">Alpha Med · lecture handout · sample content</div>
</body></html>
HTML
  wkhtmltopdf --quiet --enable-local-file-access /tmp/nabd-media/page.html "media/pdfs/$1" 2>/dev/null
  echo "pdf: $1"
}

pdf_page upper-limb-osteology.pdf "Anatomy · Upper Limb · Handout" "Osteology of the Shoulder Girdle" '
<h2>Learning objectives</h2>
<ul>
<li>Name the bones of the shoulder girdle and their palpable landmarks.</li>
<li>Describe the joints they form and the movements available at each.</li>
<li>Relate two common fractures to the anatomy that explains their complications.</li>
</ul>
<h2>The clavicle</h2>
<p>The clavicle is the only bony link between the upper limb and the axial skeleton. It is S-shaped, subcutaneous throughout, and fractures most often at the junction of its middle and lateral thirds — the weakest point, where the curve changes direction.</p>
<table><tr><th>Feature</th><th>Detail</th></tr>
<tr><td>Medial end</td><td>Enlarged, articulates with the manubrium (sternoclavicular joint)</td></tr>
<tr><td>Lateral end</td><td>Flattened, articulates with the acromion (acromioclavicular joint)</td></tr>
<tr><td>Attachments</td><td>Deltoid, trapezius, pectoralis major, sternocleidomastoid, subclavius</td></tr>
<tr><td>Clinical</td><td>Supraclavicular nerves lie superficial — injury after fracture causes referred pain over the shoulder</td></tr></table>
<div class="note"><strong>Exam point.</strong> The brachial plexus and subclavian vessels pass behind the clavicle. A displaced fracture can injure them, so always test sensation and pulses distally.</div>
<h2>The scapula</h2>
<p>A triangular flat bone overlying ribs 2–7. Its glenoid cavity is shallow and faces laterally, accepting less than a third of the humeral head — mobility is bought at the price of stability, which is why the rotator cuff matters so much.</p>
<ul>
<li><strong>Spine</strong> divides the dorsum into supraspinous and infraspinous fossae.</li>
<li><strong>Acromion</strong> forms the roof of the shoulder and articulates with the clavicle.</li>
<li><strong>Coracoid process</strong> is the attachment of the short head of biceps, coracobrachialis and pectoralis minor.</li>
</ul>
<h2>Self-check</h2>
<ul>
<li>Why does a clavicular fracture heal with a visible lump? <em>Answer: callus formation at the fracture site, which is subcutaneous.</em></li>
<li>Which movement is lost first in a rotator-cuff tear? <em>Answer: initiation of abduction, then external rotation.</em></li>
</ul>'

pdf_page cardiovascular-physiology.pdf "Physiology · Cardiovascular · Handout" "The Cardiac Cycle & Pressure–Volume Loop" '
<h2>Phases at a glance</h2>
<table><tr><th>Phase</th><th>Valves</th><th>Pressure relation</th></tr>
<tr><td>Atrial systole</td><td>AV open, semilunar closed</td><td>Ventricular pressure below atrial</td></tr>
<tr><td>Isovolumetric contraction</td><td>All closed</td><td>Ventricular pressure rises, volume constant</td></tr>
<tr><td>Rapid ejection</td><td>Semilunar open</td><td>Ventricular above aortic</td></tr>
<tr><td>Isovolumetric relaxation</td><td>All closed</td><td>Ventricular pressure falls, volume constant</td></tr>
<tr><td>Filling</td><td>AV open</td><td>Atrial above ventricular</td></tr></table>
<h2>The pressure–volume loop</h2>
<ul>
<li><strong>EDV</strong> ~120 ml, <strong>ESV</strong> ~50 ml, so stroke volume ~70 ml and ejection fraction ~58%.</li>
<li>The right side of the loop is the <em>end-systolic pressure–volume relation</em>: contractility shifts this line.</li>
<li>Increased preload widens the loop to the right; increased afterload raises the top edge and reduces stroke volume.</li>
</ul>
<div class="note"><strong>Exam point.</strong> The first heart sound is AV valve closure at the start of isovolumetric contraction. The second is semilunar closure at the end of ejection.</div>
<h2>What to be able to draw</h2>
<ul>
<li>The Wiggers diagram with aortic, ventricular and atrial pressures aligned.</li>
<li>The PV loop with all four corners labelled and the effect of each of preload, afterload and contractility.</li>
</ul>'

pdf_page general-pathology.pdf "Pathology · General · Handout" "Cell Injury & Adaptation" '
<h2>Adaptations before injury</h2>
<ul>
<li><strong>Hypertrophy</strong> — larger cells (myocardium in hypertension).</li>
<li><strong>Hyperplasia</strong> — more cells (prostate, breast).</li>
<li><strong>Atrophy</strong> — smaller cells (disuse, denervation).</li>
<li><strong>Metaplasia</strong> — one adult cell type replaced by another (squamous metaplasia in smokers).</li>
</ul>
<h2>Reversible vs irreversible</h2>
<table><tr><th>Reversible</th><th>Irreversible</th></tr>
<tr><td>Cellular swelling, fatty change</td><td>Membrane damage, mitochondrial permeability transition</td></tr>
<tr><td>Ribosomal detachment</td><td>Nuclear dissolution (karyolysis, pyknosis, karyorrhexis)</td></tr>
<tr><td>Restored by removing the insult</td><td>Committed to death</td></tr></table>
<div class="note"><strong>Exam point.</strong> The single most reliable morphological marker of irreversible injury is loss of membrane integrity — calcium floods in and activates phospholipases and proteases.</div>
<h2>Mechanisms to memorise</h2>
<ul>
<li>ATP depletion → failure of the Na⁺/K⁺ pump → swelling.</li>
<li>Mitochondrial damage → cytochrome c release → apoptosis.</li>
<li>Free radicals → lipid peroxidation of membranes.</li>
<li>Membrane damage → enzyme leak, which is what we measure in blood.</li>
</ul>'

pdf_page pharmacology-ans.pdf "Pharmacology · Autonomic · Handout" "Cholinergic & Adrenergic Pharmacology" '
<h2>Receptor map</h2>
<table><tr><th>Receptor</th><th>Main location</th><th>Effect of agonist</th></tr>
<tr><td>M2</td><td>Heart</td><td>Bradycardia, reduced AV conduction</td></tr>
<tr><td>M3</td><td>Smooth muscle, glands</td><td>Bronchoconstriction, secretion, bladder contraction</td></tr>
<tr><td>α1</td><td>Vascular smooth muscle</td><td>Vasoconstriction, mydriasis</td></tr>
<tr><td>β1</td><td>Heart</td><td>Tachycardia, increased contractility</td></tr>
<tr><td>β2</td><td>Bronchi, uterus</td><td>Bronchodilation, tocolysis</td></tr></table>
<h2>Drugs worth knowing cold</h2>
<ul>
<li><strong>Atropine</strong> — competitive muscarinic antagonist; used in bradycardia and organophosphate poisoning.</li>
<li><strong>Neostigmine</strong> — acetylcholinesterase inhibitor; reverses non-depolarising blockade.</li>
<li><strong>Salbutamol</strong> — β2 agonist; tremor and tachycardia are the classic side effects.</li>
<li><strong>Propranolol</strong> — non-selective β blocker; contraindicated in asthma.</li>
</ul>
<div class="note"><strong>Exam point.</strong> Organophosphate poisoning presents with DUMBELS; atropine treats the muscarinic effects but not the nicotinic ones, so add pralidoxime early.</div>'

pdf_page histology-basic-tissues.pdf "Histology · Basic Tissues · Handout" "Epithelium & Connective Tissue" '
<h2>Classifying an epithelium</h2>
<ul>
<li>Count the layers: simple (one) or stratified (more than one).</li>
<li>Look at the surface cell: squamous, cuboidal or columnar.</li>
<li>Note specialisations: cilia, microvilli, keratin, goblet cells.</li>
</ul>
<table><tr><th>Type</th><th>Where</th><th>Why there</th></tr>
<tr><td>Simple squamous</td><td>Alveoli, endothelium</td><td>Thin, for diffusion</td></tr>
<tr><td>Simple cuboidal</td><td>Kidney tubules</td><td>Transport, secretion</td></tr>
<tr><td>Simple columnar</td><td>Stomach, intestine</td><td>Secretion and absorption</td></tr>
<tr><td>Stratified squamous</td><td>Skin, oesophagus</td><td>Wear and tear</td></tr>
<tr><td>Pseudostratified ciliated</td><td>Trachea</td><td>Mucociliary clearance</td></tr>
<tr><td>Transitional</td><td>Urinary tract</td><td>Stretches without leaking</td></tr></table>
<h2>Connective tissue families</h2>
<ul>
<li><strong>Loose</strong> — areolar, around vessels and organs.</li>
<li><strong>Dense regular</strong> — tendon and ligament, collagen parallel to force.</li>
<li><strong>Dense irregular</strong> — dermis, resistance in several directions.</li>
<li><strong>Specialised</strong> — cartilage, bone, blood, adipose.</li>
</ul>
<div class="note"><strong>Exam point.</strong> Identify a tissue by its extracellular matrix first, then by the cells. Matrix composition tells you the mechanical job.</div>'

echo
echo "done. videos: $(ls media/videos | wc -l)  pdfs: $(ls media/pdfs | wc -l)  icons: $(ls public/icons | wc -l)"
du -sh media public/icons
