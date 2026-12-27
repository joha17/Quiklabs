/**
 * Qué piezas de BodyParts3D forman cada estructura del atlas. `tris` es el presupuesto en calidad Alta.
 * `ctx` agrupa lo que se hace sombra entre sí; `a` y `b` son los tejidos con tono propio dentro de la pieza.
 */
const V = (n) => `(${n}) (thoracic|cervical|lumbar) vertebra`;
const ORD = 'First|Second|Third|Fourth|Fifth|Sixth|Seventh|Eighth|Ninth|Tenth|Eleventh|Twelfth';
const FINGER = 'thumb|index finger|middle finger|ring finger|little finger';
const TOE = 'big toe|second toe|third toe|fourth toe|little toe';
const SKIP_VESSEL = /penis|testicular|nerve|bronchial tree|Bronchial|cardiac|coronary|septal branch|ventric|marginal vein|biliary|interventricular|Hepatovenous/i;
const PULM = /pulmonary|lingular|Apical part|lobar artery|^(Trunk of |Superior part of |Inferior part of |Anterior part of |Posterior part of |Superior branch of |Inferior branch of |Medial branch of |Lateral branch of |Anterior branch of |Posterior branch of |Basal branch of |Laterobasal branch of |Mediobasal branch of |Accessory subsuperior branch of )?(left |right )?(lateral |medial |anterior |posterior |superior |apical )?(basal )?segmental (artery|vein)$/i;
const vessel = (kind) => (n) => {
  if (SKIP_VESSEL.test(n) || PULM.test(n) || /aorta|vena cava/i.test(n)) return false;
  const art = /arter|trunk/i.test(n) && !/vein|venous|portal/i.test(n);
  const vein = /vein|venous|portal/i.test(n);
  return kind === 'a' ? art : vein;
};

export const GROUPS = [
  // ── Huesos ──
  { id: 'skull', pack: 'bones', ctx: 'bone', tris: 17000, items: /^(Frontal bone|(left |right )?(parietal|temporal|zygomatic|nasal|lacrimal|palatine) bone|Occipital bone|Sphenoid bone|Ethmoid|Vomer|(left |right )?maxilla|(left |right )?inferior nasal concha|.*upper .*tooth)$/i, a: /tooth/ },
  { id: 'mandible', pack: 'bones', ctx: 'bone', tris: 5200, items: /^Mandible$|lower .*tooth$/, a: /tooth/ },
  { id: 'cervical', pack: 'bones', ctx: 'bone', tris: 6200, items: new RegExp(`^(Atlas|Axis|${V(ORD)}|Intervertebral disk of (axis|\\w+ cervical vertebra))$`), not: /thoracic|lumbar/, a: /disk/ },
  { id: 'thoracicV', pack: 'bones', ctx: 'bone', tris: 9600, items: new RegExp(`^(${V(ORD)}|Intervertebral disk of .*)$`), only: /thoracic/, a: /disk/ },
  { id: 'lumbar', pack: 'bones', ctx: 'bone', tris: 6000, items: new RegExp(`^(${V(ORD)}|Intervertebral disk of .*)$`), only: /lumbar/, a: /disk/ },
  { id: 'sacrum', pack: 'bones', ctx: 'bone', tris: 3200, items: /^(Sacrum|Coccyx|Intervertebral disk)$/, a: /disk/ },
  { id: 'sternum', pack: 'bones', ctx: 'bone', tris: 1800, items: /^(Manubrium|Body of sternum|Xiphoid process)$/ },
  { id: 'clavicles', pack: 'bones', ctx: 'bone', tris: 1200, items: /clavicle$/ },
  { id: 'scapulae', pack: 'bones', ctx: 'bone', tris: 4600, items: /scapula$/ },
  { id: 'humeri', pack: 'bones', ctx: 'bone', tris: 2600, items: /humerus$/ },
  { id: 'radii', pack: 'bones', ctx: 'bone', tris: 1300, items: /radius$/ },
  { id: 'ulnae', pack: 'bones', ctx: 'bone', tris: 1600, items: /ulna$/ },
  { id: 'handBones', pack: 'bones', ctx: 'bone', tris: 9000, items: new RegExp(`(phalanx of (left|right) (${FINGER})|metacarpal bone|(Left|Right) (scaphoid|lunate|triquetral|pisiform|trapezium|trapezoid|capitate|hamate))$`) },
  { id: 'pelvisBone', pack: 'bones', ctx: 'bone', tris: 4600, items: /hip bone$/ },
  { id: 'femora', pack: 'bones', ctx: 'bone', tris: 3600, items: /femur$/ },
  { id: 'patellae', pack: 'bones', ctx: 'bone', tris: 500, items: /patella$/ },
  { id: 'tibiae', pack: 'bones', ctx: 'bone', tris: 2200, items: /tibia$/ },
  { id: 'fibulae', pack: 'bones', ctx: 'bone', tris: 1400, items: /fibula$/ },
  { id: 'footBones', pack: 'bones', ctx: 'bone', tris: 10500, items: new RegExp(`(phalanx of (left|right) (${TOE})|metatarsal bone|(Left|Right) (calcaneus|talus|cuboid bone)|cuneiform bone|Navicular bone of (left|right) foot|Sesamoid bone of (left|right) foot)$`) },
  { id: 'ribs', pack: 'bones', ctx: 'bone', tris: 13000, items: /rib$/ },
  { id: 'costalCartilage', pack: 'bones', ctx: 'bone', tris: 2600, items: /costal cartilage$/ },

  // ── Músculos ── (dorsal ancho, recto del abdomen y cara no vienen en la colección: se obtienen de la piel en build.mjs)
  { id: 'neckM', pack: 'muscles', ctx: 'muscle', fibres: true, tris: 13000, items: /(sternocleidomastoid|splenius capitis|splenius cervicis|semispinalis capitis|levator scapulae|scalenus (anterior|medius|posterior)|sternohyoid|omohyoid|sternothyroid|thyrohyoid|digastric|mylohyoid|stylohyoid|longus capitis)$/ },
  { id: 'trapezius', pack: 'muscles', ctx: 'muscle', fibres: true, tris: 7000, items: /trapezius$/ },
  { id: 'deltoids', pack: 'muscles', ctx: 'muscle', fibres: true, tris: 4600, items: /deltoid$/ },
  { id: 'pectorals', pack: 'muscles', ctx: 'muscle', fibres: true, tris: 7000, items: /pectoralis (major|minor)$/ },
  { id: 'back', as: 'lats', pack: 'muscles', ctx: 'muscle', fibres: true, tris: 9000, items: /(teres (major|minor)|infraspinatus muscle|supraspinatus|rhomboid (major|minor)|longissimus thoracis|iliocostalis (lumborum|thoracis)|spinalis thoracis)$/ },
  { id: 'biceps', pack: 'muscles', ctx: 'muscle', fibres: true, tris: 3600, items: /(biceps brachii|brachialis|coracobrachialis)$/ },
  { id: 'triceps', pack: 'muscles', ctx: 'muscle', fibres: true, tris: 3600, items: /(triceps brachii|anconeus)$/ },
  { id: 'forearmM', pack: 'muscles', ctx: 'muscle', fibres: true, tris: 21000, items: /(brachioradialis|extensor carpi radialis (longus|brevis)|extensor carpi ulnaris|extensor digiti minimi|extensor digitorum|extensor indicis|extensor pollicis (longus|brevis)|abductor pollicis longus|flexor carpi (radialis|ulnaris)|flexor digitorum (profundus|superficialis)|flexor pollicis longus|palmaris longus|pronator (teres|quadratus)|supinator|abductor pollicis brevis|flexor pollicis brevis|opponens pollicis|adductor pollicis|of (left|right) hand)$/, not: /vein|arter|venous/ },
  { id: 'obliques', pack: 'muscles', ctx: 'muscle', fibres: true, tris: 21000, items: /(external oblique|serratus anterior|External intercostal muscle)$/ },
  { id: 'glutes', pack: 'muscles', ctx: 'muscle', fibres: true, tris: 7600, items: /(gluteus (maximus|medius|minimus)|piriformis|gemellus (superior|inferior)|quadratus femoris|obturator (internus|externus))$/ },
  { id: 'quadriceps', pack: 'muscles', ctx: 'muscle', fibres: true, tris: 11000, items: /(rectus femoris|vastus (lateralis|medialis|intermedius)|sartorius|tensor fasciae latae|iliotibial tract)$/, a: /tract/ },
  { id: 'hamstrings', pack: 'muscles', ctx: 'muscle', fibres: true, tris: 6000, items: /(biceps femoris|semitendinosus|semimembranosus)$/ },
  { id: 'adductors', pack: 'muscles', ctx: 'muscle', fibres: true, tris: 7000, items: /(adductor (longus|brevis|magnus|minimus)|gracilis|pectineus|psoas major|iliacus)$/ },
  { id: 'calves', pack: 'muscles', ctx: 'muscle', fibres: true, tris: 9000, items: /(gastrocnemius|soleus|plantaris|popliteus|calcaneal tendon|tibialis posterior|flexor hallucis longus|flexor digitorum longus)$/, a: /tendon/ },
  { id: 'tibialis', pack: 'muscles', ctx: 'muscle', fibres: true, tris: 14000, items: /(tibialis anterior|extensor digitorum longus|extensor hallucis (longus|brevis)|fibularis (longus|brevis|tertius)|flexor digitorum brevis|abductor hallucis|(abductor|flexor|opponens) digiti minimi( brevis)? of (left|right) foot|adductor hallucis|flexor hallucis brevis)$/ },

  // ── Corazón y vasos ──
  { id: 'heart', pack: 'vessels', ctx: 'heart', tris: 12000, items: /^(Wall of ventricle|Wall of (left|right) atrium)$/ },
  { id: 'coronary', as: 'heart', pack: 'vessels', ctx: 'heart', tris: 7000, tone: 'a', items: /(coronary|cardiac vein|Coronary sinus|nterior interventricular vein|septal branch|osterior vein of left ventricle|conus artery|marginal vein|interventricular artery)/i },
  { id: 'aorta', pack: 'vessels', ctx: 'vessel', tris: 3200, items: /^(Abdominal aorta|Arch of aorta|Ascending aorta|Descending thoracic aorta)$/ },
  { id: 'arteries', pack: 'vessels', ctx: 'vessel', tris: 47000, items: vessel('a') },
  { id: 'venaCava', pack: 'vessels', ctx: 'vessel', tris: 1600, items: /^(Superior|Inferior) vena cava$/ },
  { id: 'veins', pack: 'vessels', ctx: 'vessel', tris: 47000, items: vessel('v') },
  { id: 'pulmonaryVessels', pack: 'vessels', ctx: 'vessel', tris: 13000, items: (n) => PULM.test(n) && !/bronch/i.test(n), b: /vein/i },

  // ── Nervioso y sentidos ──
  { id: 'brain', pack: 'brain', ctx: 'brain', tris: 26000, items: /(gyrus|insula|occipital lobe|parietal lobule)$/ },
  { id: 'cerebellum', pack: 'brain', ctx: 'brain', tris: 7000, items: /^Cerebellum$/ },
  { id: 'brainstem', pack: 'brain', ctx: 'brain', tris: 4600, items: /^(Pons|Medulla oblongata|Midbrain)$/ },
  { id: 'hypothalamus', pack: 'brain', ctx: 'none', tris: 900, items: /^(Hypothalamus|Tuber cinereum|Mammillary body)$/ },
  { id: 'pituitary', pack: 'brain', ctx: 'none', tris: 500, items: /^Pituitary gland$/ },
  { id: 'pineal', pack: 'brain', ctx: 'none', tris: 360, items: /^Pineal body$/ },
  { id: 'eyes', pack: 'brain', ctx: 'none', tris: 3600, items: /(sclera|lens|iris)$/, a: /iris/, b: /lens/ },
  { id: 'opticNerves', pack: 'brain', ctx: 'none', tris: 1500, items: /^((Left|Right) optic (nerve|tract)|Optic chiasm)$/ },

  // ── Vísceras ──
  { id: 'larynx', pack: 'viscera', ctx: 'none', tris: 11000, whole: true, items: /^(Thyroid cartilage|Cricoid cartilage|Epiglottis|Hyoid bone|(Left|Right) (arytenoid|corniculate) cartilage|(Left|Right) thyrohyoid membrane|Median (cricothyroid|thyrohyoid) ligament)$/, a: /Hyoid/, b: /membrane|ligament/ },
  { id: 'trachea', pack: 'viscera', ctx: 'none', tris: 3400, items: /^Trachea$/ },
  { id: 'bronchi', pack: 'viscera', ctx: 'none', tris: 15000, items: /(main bronchus( proper)?|bronchial tree)$/ },
  { id: 'diaphragm', pack: 'viscera', ctx: 'none', fibres: 'radial', tris: 5000, items: /^Diaphragm$/ },
  { id: 'salivary', pack: 'viscera', ctx: 'none', tris: 1200, items: /(sublingual|submandibular) gland$/ },
  { id: 'mouth', pack: 'viscera', ctx: 'none', tris: 4600, items: /^(Tongue|Gingiva of (upper|lower) jaw|.* tooth)$/, a: /tooth/ },
  { id: 'esophagus', pack: 'viscera', ctx: 'none', tris: 1000, items: /^Esophagus$/ },
  { id: 'stomach', pack: 'viscera', ctx: 'none', tris: 1810, items: /^Stomach$/ },
  { id: 'gallbladder', pack: 'viscera', ctx: 'none', tris: 1800, items: /^(Gallbladder|Cystic duct|Common hepatic duct|(Left|Right) hepatic duct)$/ },
  { id: 'pancreas', pack: 'viscera', ctx: 'none', tris: 2600, items: /^Parenchyma of pancreas$/ },
  { id: 'smallIntestine', pack: 'viscera', ctx: 'gut', tris: 15000, items: /^(Duodenum|(Proximal|Middle|Distal) part of (jejunum|ileum)|Ileocecal junction)$/ },
  { id: 'colon', pack: 'viscera', ctx: 'gut', tris: 15000, items: /^((Ascending|Transverse|Descending|Sigmoid) colon|Cecum|Appendix|Taenia \w+)$/, a: /Taenia/ },
  { id: 'rectum', pack: 'viscera', ctx: 'gut', tris: 1500, items: /^(Rectum|External anal sphincter)$/ },
  { id: 'spleen', pack: 'viscera', ctx: 'none', tris: 1330, items: /^Spleen$/ },
  { id: 'thymus', pack: 'viscera', ctx: 'none', tris: 1800, items: /lobe of thymus$/ },
  { id: 'adrenals', pack: 'viscera', ctx: 'none', tris: 1800, items: /adrenal gland$/ },
  { id: 'kidneys', pack: 'viscera', ctx: 'none', tris: 4200, items: /^(Left|Right) kidney$/ },
  { id: 'ureters', pack: 'viscera', ctx: 'none', tris: 1800, items: /ureter$/ },
  { id: 'bladder', pack: 'viscera', ctx: 'none', tris: 226, items: /^Urinary bladder$/ },
  { id: 'testes', pack: 'viscera', ctx: 'none', tris: 422, items: /testis$/ },
  { id: 'epididymides', pack: 'viscera', ctx: 'none', tris: 314, items: /epididymis$/ },
  { id: 'prostate', pack: 'viscera', ctx: 'none', tris: 442, items: /^Prostate$/ },
  { id: 'seminalVesicles', pack: 'viscera', ctx: 'none', tris: 730, items: /seminal vesicle$/ },
  { id: 'vasDeferens', pack: 'viscera', ctx: 'none', tris: 1200, items: /deferent duct$/ },

  // ── Piel ──
  { id: 'eyebrows', pack: 'skin', ctx: 'none', tris: 7712, items: /^Eyebrow$/ },
  { id: 'scalpHair', pack: 'skin', ctx: 'none', tris: 18006, items: /^Hair of head$/ },
];
