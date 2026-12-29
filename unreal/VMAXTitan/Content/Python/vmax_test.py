# Nivelul "VMAX Test": pista si hala scoase exact din jocul de test (repo kart-vmax-recreat), cu asfaltul, bordurile,
# parapetele si podeaua coapte in texturi, plus lumina din lampile lui. E un nivel separat: VMAX_Titan ramane cum era.
import json
import os
import unreal
import vmax_hala as h

DOSAR = h.RAD + '/Test_v5'       # versiune noua de scena = dosar nou, ca sa se reimporte
GLB = 'VMAX_Test_v5.glb'      # alt nume la fiecare versiune, ca sa nu ramana fisierul vechi fara sa stim
LUMENI_LAMPA = 4500.0          # o lampa din tavan la intensitate 1
LUMENI_POD = 1400.0            # o lampa de sub etaj
INTUNERIC = 0.0                # trepte de expunere: mai mare = mai intunecat, negativ = mai luminos (-0.5, -1 ...)
TUBURI = 300.0                 # cat de tare stralucesc tuburile din tavan
ASFALT_MAT = 0.28              # cat de mat e asfaltul: mai mare = reflexii mai moi; 0 = ca in model (ud)
ASFALT_RELIEF = 0.25           # granulatia asfaltului; mai mare = mai aspru, dar reflexiile "fierb"
ASFALT_GRANULE = 0.0           # boabe deschise/inchise in culoare (0..1); peste 0.2 arata patat
UZURA_VOPSEA = 0.7             # cat de tocita e vopseaua de pe borduri si linii (0 = noua)
UZURA_PRAG = 0.2               # mai mare = mai multe locuri tocite
ASFALT_PETE = 0.0              # pete de luciu (0..1)
ASFALT_INCHIS = 0.7            # cat de deschis e asfaltul (1 = ca in model)
CEATA = 0.0012                 # aerul din hala; 0 = fara


def _import_scena(pas):
    active = h._active(DOSAR, unreal.StaticMesh) if unreal.EditorAssetLibrary.does_directory_exist(DOSAR) else {}
    f = os.path.join(h.SURSE, 'Modele', GLB)
    if not os.path.exists(f):
        raise RuntimeError('Lipseste fisierul ' + f)
    nume = h._numele_din_glb(f)
    if len(active) < len(nume):
        pas('Import ' + GLB + ' (pista, hala, texturi; poate dura cateva minute)')
        for metoda in (h._importa, h._importa_interchange):
            try:
                metoda(f, DOSAR)
            except Exception as ex:
                h.atentie('import prin %s: %s' % (metoda.__name__, ex))
            active = h._active(DOSAR, unreal.StaticMesh)
            if active:
                break
    if not active:
        raise RuntimeError('Scena nu s-a importat. Vezi mesajele din Output Log.')
    if len(active) < len(nume):
        h.atentie('s-au importat %d din %d bucati de scena' % (len(active), len(nume)))
    return active


def _nivel():
    baza, i, cale = h.RAD + '/Harti/VMAX_Test', 1, h.RAD + '/Harti/VMAX_Test'
    while unreal.EditorAssetLibrary.does_asset_exist(cale):
        i += 1
        cale = '%s_%d' % (baza, i)
    if not unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).new_level(cale):
        raise RuntimeError('Nu am putut crea nivelul ' + cale)
    return cale


def _imagine():
    """Aceeasi camera, ceata si claritate ca in nivelul principal; materialele vin din model, nu se inlocuiesc."""
    import vmax_imagine as im
    im._textura.cache = None
    p = im.PROFILE['max']
    pasi = [('costumul pilotului', im._pilot), ('lampi', im._lumini), ('camera', lambda: _ca_in_test(im, p)),
            ('ceata', lambda: _aer(im, p)), ('claritate', lambda: im._claritate(p))]
    pasi.insert(1, ('kartul (cauciucuri, uzura)', im._kart_folosit))
    for nume, pas in pasi:
        try:
            pas()
        except Exception as ex:
            h.atentie('%s: %s' % (nume, str(ex).split('\n')[0]))


def _ca_in_test(im, p):
    """Hala intunecata, asfalt negru, contrast de film: expunerea automata singura o face gri si spalacita."""
    im._camera(p)
    v = next(a for a in h._act().get_all_level_actors() if isinstance(a, unreal.PostProcessVolume) and str(a.get_folder_path()).startswith('VMAX'))
    s = v.get_editor_property('settings')
    for k, x in dict(auto_exposure_bias=-INTUNERIC, local_exposure_highlight_contrast_scale=0.8, local_exposure_shadow_contrast_scale=0.8,
                     indirect_lighting_intensity=1.6, motion_blur_amount=0.0, vignette_intensity=0.4, film_grain_intensity=0.12, sharpen=1.0, bloom_intensity=0.9,
                     color_contrast=unreal.Vector4(1, 1, 1, 1.06), color_saturation=unreal.Vector4(1, 1, 1, 1.0),
                     color_contrast_shadows=unreal.Vector4(1, 1, 1, 1.0), color_gamma_shadows=unreal.Vector4(1, 1, 1, 1.05),
                     film_slope=0.88, film_toe=0.55, film_shoulder=0.26).items():
        h.pune(s, **{'override_' + k: True, k: x})
    h.pune(v, settings=s)


def _aer(im, p):
    """Ceata mult mai fina decat in nivelul principal: acolo, cu 120 de lampi, punea un val laptos peste tot."""
    im._ceata(p)
    for a in h._act().get_all_level_actors():
        if isinstance(a, unreal.ExponentialHeightFog):
            h.pune(a.component, fog_density=CEATA, volumetric_fog_extinction_scale=0.5, enable_volumetric_fog=CEATA > 0)
        elif isinstance(a, unreal.RectLight) and str(a.get_folder_path()).startswith('VMAX/Lumina'):
            h.pune(a.get_component_by_class(unreal.RectLightComponent), volumetric_scattering_intensity=0.35)


def _tuburile():
    """Unreal nu preia intensitatea tuburilor din fisier, asa ca raman negre: le dam un material care chiar emite lumina."""
    import vmax_imagine as im
    with open(os.path.join(h.SURSE, 'Modele', GLB), 'rb') as f:
        cap = f.read(20)
        j = json.loads(f.read(int.from_bytes(cap[12:16], 'little')))
    aprinse = []
    for m in j['meshes']:
        mat = j['materials'][m['primitives'][0]['material']]
        tarie = mat.get('extensions', {}).get('KHR_materials_emissive_strength', {}).get('emissiveStrength', 1)
        if tarie > 3:
            aprinse.append(m['name'])
    g = im.Graf('VMAX_Tub', shading_model=unreal.MaterialShadingModel.MSM_UNLIT, two_sided=True)
    im._merge_pe(g, 'nanite')
    culoare = g.nod('Constant3Vector', constant=unreal.LinearColor(0.91, 0.95, 1.0, 1.0))
    g.iesire(g.ori(culoare, g.nr('Putere', TUBURI)), 'MP_EMISSIVE_COLOR')
    tub = g.gata()
    scena, n = h._active(DOSAR, unreal.StaticMesh), 0
    for nume in aprinse:
        a = h._gaseste(nume, scena)
        if a:
            a.set_material(0, tub)
            unreal.EditorAssetLibrary.save_loaded_asset(a)
            n += 1
    return n


def _asfaltul():
    """Asfaltul din model are un relief prea fin pentru textura lui si reflexiile ies pixelate. Il refacem: culoarea si
    luciul din model, iar granulatia din asfaltul de 4K al proiectului, repetata des."""
    import vmax_imagine as im
    with open(os.path.join(h.SURSE, 'Modele', GLB), 'rb') as f:
        cap = f.read(20)
        j = json.loads(f.read(int.from_bytes(cap[12:16], 'little')))
        f.read(8)
        bin_ = f.read()
    mat = next(m for m in j['materials'] if m['name'] == 'T_road')
    pbr = mat['pbrMetallicRoughness']
    temp = os.path.join(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_saved_dir()), 'VMAX_Test')
    os.makedirs(temp, exist_ok=True)
    surse = {}
    for nume, cheie in (('VT_Asfalt_C', 'baseColorTexture'), ('VT_Asfalt_R', 'metallicRoughnessTexture')):
        v = j['bufferViews'][j['images'][j['textures'][pbr[cheie]['index']]['source']]['bufferView']]
        o = v.get('byteOffset', 0)
        surse[nume] = os.path.join(temp, nume + '.jpg')
        with open(surse[nume], 'wb') as g:
            g.write(bin_[o:o + v['byteLength']])
    surse['VT_Asfalt_N'] = os.path.join(temp, 'VT_Asfalt_N.jpg')
    with open(os.path.join(h.SURSE, 'Texturi', 'T_Asfalt4K_Normal.jpg'), 'rb') as a, open(surse['VT_Asfalt_N'], 'wb') as b:
        b.write(a.read())
    for nume, sursa in (('VT_Asfalt_Gr', 'T_Asfalt4K_Culoare.jpg'), ('VT_Asfalt_Lu', 'T_Asfalt4K_ORM.jpg')):
        surse[nume] = os.path.join(temp, nume + '.jpg')
        with open(os.path.join(h.SURSE, 'Texturi', sursa), 'rb') as a, open(surse[nume], 'wb') as b:
            b.write(a.read())
    tex = {}
    for nume, fisier in surse.items():
        cale = DOSAR + '/Asfalt/' + nume
        if not unreal.EditorAssetLibrary.does_asset_exist(cale):
            h._importa(fisier, DOSAR + '/Asfalt')
        t = unreal.EditorAssetLibrary.load_asset(cale)
        if not t:
            raise RuntimeError('textura ' + nume + ' nu s-a importat')
        if nume.endswith('_N'):
            h.pune(t, srgb=False, compression_settings=unreal.TextureCompressionSettings.TC_NORMALMAP, flip_green_channel=False)
        elif nume.endswith(('_R', '_Lu')):
            h.pune(t, srgb=False, compression_settings=unreal.TextureCompressionSettings.TC_MASKS)
        else:
            h.pune(t, srgb=True)
        unreal.EditorAssetLibrary.save_loaded_asset(t)
        tex[nume] = t
    g = im.Graf('VMAX_Test_Asfalt', two_sided=True)
    im._merge_pe(g, 'nanite')
    uv = g.nod('TextureCoordinate')
    des = g.ori(uv, g.nod('Constant2Vector', r=48.0, g=34.0))       # o repetare la cam 1,7 m
    rar = g.ori(uv, g.nod('Constant2Vector', r=11.0, g=8.0))        # pete mari de luciu, ca pe o pista folosita
    boabe = g.mix(g.ct(1.0), g.ori((g.tex('T_Granule', tex['VT_Asfalt_Gr'], des), 'G'), g.ct(2.27)), g.nr('Granule', ASFALT_GRANULE))    # media texturii = 0,44
    g.iesire(g.ori(g.ori((g.tex('T_Culoare', tex['VT_Asfalt_C'], uv), 'RGB'), boabe), g.nr('Inchis', ASFALT_INCHIS)), 'MP_BASE_COLOR')
    pete = g.ori(g.op('Subtract', g.ori((g.tex('T_Luciu', tex['VT_Asfalt_Lu'], rar), 'G'), g.ct(3.0)), g.ct(1.5)), g.nr('Pete', ASFALT_PETE))        # media = 0
    rug = g.op('Add', g.op('Add', (g.tex('T_Rugozitate', tex['VT_Asfalt_R'], uv), 'G'), g.nr('Mat', ASFALT_MAT)), pete)
    sat = g.nod('Saturate')
    g.leaga(rug, sat, '')
    g.iesire(sat, 'MP_ROUGHNESS')
    g.iesire(g.ct(0.35), 'MP_SPECULAR')
    drept = g.nod('Constant3Vector', constant=unreal.LinearColor(0.0, 0.0, 1.0, 0.0))
    g.iesire(g.mix(drept, (g.tex('T_Normala', tex['VT_Asfalt_N'], des), 'RGB'), g.nr('Relief', ASFALT_RELIEF)), 'MP_NORMAL')
    asfalt = g.gata()
    n = 0
    for nume, a in h._active(DOSAR, unreal.StaticMesh).items():
        if 'T_road' in nume:
            a.set_material(0, asfalt)
            unreal.EditorAssetLibrary.save_loaded_asset(a)
            n += 1
    return n


def _vopseaua():
    """Borduri, linii, grila si sigla: culori curate, cu 8 mm peste asfalt si fara Nanite, ca sa nu se amestece cu el."""
    import vmax_imagine as im
    culori = {'T_vopsea_alb': (0.36, 0.35, 0.33), 'T_vopsea_rosu': (0.23, 0.012, 0.010), 'T_vopsea_negru': (0.012, 0.012, 0.013)}
    tex = {n: unreal.EditorAssetLibrary.load_asset(DOSAR + '/Asfalt/' + n) for n in ('VT_Asfalt_N', 'VT_Asfalt_Gr')}
    if not all(tex.values()):
        raise RuntimeError('texturile asfaltului nu sunt importate')
    mats = {}
    for cheie, c in culori.items():
        g = im.Graf('VMAX_Test_' + cheie[2:], two_sided=True)
        # dupa pozitia din lume, ca granulatia sa fie aceeasi cu a asfaltului de sub ea
        poz = g.nod('WorldPosition')
        xy = g.nod('ComponentMask', r=True, g=True, b=False, a=False)
        g.leaga(poz, xy, '')
        des = g.ori(xy, g.ct(1.0 / 170.0))
        rar = g.ori(xy, g.ct(1.0 / 620.0))
        pete = g.nod('Saturate')                                             # tocire: unde granulele ies prin vopsea
        g.leaga(g.ori(g.op('Subtract', g.ct(UZURA_PRAG), g.ori((g.tex('T_Granule', tex['VT_Asfalt_Gr'], des), 'G'),
                                                               (g.tex('T_Pete', tex['VT_Asfalt_Gr'], rar), 'G'))), g.ct(9.0)), pete, '')
        tocit = g.ori(pete, g.nr('Uzura', UZURA_VOPSEA))
        g.iesire(g.mix(g.cul('Culoare', c), g.cul('Dedesubt', (0.03, 0.03, 0.032)), tocit), 'MP_BASE_COLOR')
        g.iesire(g.nr('Rugozitate', 0.62), 'MP_ROUGHNESS')
        g.iesire(g.ct(0.3), 'MP_SPECULAR')
        drept = g.nod('Constant3Vector', constant=unreal.LinearColor(0.0, 0.0, 1.0, 0.0))
        g.iesire(g.mix(drept, (g.tex('T_Normala', tex['VT_Asfalt_N'], des), 'RGB'), g.nr('Relief', 0.45)), 'MP_NORMAL')
        mats[cheie] = g.gata()
    ed = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem)
    n = 0
    for nume, a in h._active(DOSAR, unreal.StaticMesh).items():
        cheie = next((k for k in mats if k in nume), None)
        if not cheie and 'T_sigla' not in nume:
            continue
        if cheie:
            a.set_material(0, mats[cheie])
        try:
            s = ed.get_nanite_settings(a)
            s.set_editor_property('enabled', False)
            ed.set_nanite_settings(a, s, True)
        except Exception as ex:
            h.atentie('Nanite pe vopsea: %s' % str(ex).split('\n')[0])
        unreal.EditorAssetLibrary.save_loaded_asset(a)
        n += 1
    for actor in h._act().get_all_level_actors():
        eticheta = str(actor.get_actor_label())
        if 'T_vopsea' in eticheta or 'T_sigla' in eticheta:
            actor.set_actor_location(unreal.Vector(0.0, 0.0, 0.2), False, False)
    return n


def _sticla():
    """Panourile de pe pod: sticla transparenta cu reflexii. Sticla nu merge cu Nanite, deci il oprim pe bucatile ei."""
    import vmax_imagine as im
    g = im.Graf('VMAX_Test_Sticla', two_sided=True, blend_mode=unreal.BlendMode.BLEND_TRANSLUCENT,
                translucency_lighting_mode=unreal.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
    g.iesire(g.nod('Constant3Vector', constant=unreal.LinearColor(0.10, 0.14, 0.16, 1.0)), 'MP_BASE_COLOR')
    g.iesire(g.ct(0.03), 'MP_ROUGHNESS')
    g.iesire(g.ct(0.6), 'MP_SPECULAR')
    g.iesire(g.nr('Opacitate', 0.14), 'MP_OPACITY')
    m = g.gata()
    ed = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem)
    n = 0
    for nume, a in h._active(DOSAR, unreal.StaticMesh).items():
        if 'T_sticla' not in nume:
            continue
        a.set_material(0, m)
        s = ed.get_nanite_settings(a)
        s.set_editor_property('enabled', False)
        ed.set_nanite_settings(a, s, True)
        unreal.EditorAssetLibrary.save_loaded_asset(a)
        n += 1
    return n


def lumina():
    """Aplica lumina si tuburile pe nivelul VMAX Test deschis, fara sa-l reconstruiasca."""
    del h.avertismente[:]
    if not any(str(a.get_folder_path()).startswith('VMAX/Test') for a in h._act().get_all_level_actors()):
        unreal.EditorDialog.show_message('VMAX Test', 'Deschide intai nivelul VMAX_Test (Content Drawer > VMAX > Harti).', unreal.AppMsgType.OK)
        return
    if not (unreal.EditorAssetLibrary.does_directory_exist(DOSAR) and h._active(DOSAR, unreal.StaticMesh)):
        unreal.EditorDialog.show_message('VMAX Test', 'Scena noua nu e inca importata. Alege VMAX > Construieste nivelul VMAX Test.', unreal.AppMsgType.OK)
        return
    n = _tuburile()
    try:
        _asfaltul()
    except Exception as ex:
        h.atentie('asfaltul: %s' % str(ex).split('\n')[0])
    try:
        _vopseaua()
    except Exception as ex:
        h.atentie('vopseaua: %s' % str(ex).split('\n')[0])
    try:
        _sticla()
    except Exception as ex:
        h.atentie('sticla: %s' % str(ex).split('\n')[0])
    _imagine()
    unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).save_current_level()
    t = 'Lumina, asfaltul si vopseaua sunt refacute: %d bucati de tuburi aprinse.' % n
    if h.avertismente:
        t += '\n\n%d avertismente:\n- %s' % (len(h.avertismente), '\n- '.join(h.avertismente[:8]))
    unreal.EditorDialog.show_message('VMAX Test', t, unreal.AppMsgType.OK)


def construieste():
    del h.avertismente[:]
    with open(os.path.join(h.SURSE, 'test.json'), encoding='utf-8') as f:
        d = json.load(f)
    with open(os.path.join(h.SURSE, 'pozitii.json'), encoding='utf-8') as f:
        poz = json.load(f)                                     # pista e aceeasi, deci linia de start e aceeasi
    with unreal.ScopedSlowTask(9, 'VMAX Test') as bara:
        bara.make_dialog(True)

        def pas(t):
            h.spune(t)
            bara.enter_progress_frame(1, t)

        scena = _import_scena(pas)
        pas('Kartul si pilotul V10')
        kart = h.importa(h.spune, tuple(m for m in h.MODELE if m[0] != 'VMAX_Hala.glb'))
        pas('Nanite')
        h._nanite(scena)
        h._nanite(kart)
        pas('Nivel nou')
        cale = _nivel()
        pas('Asez pista si hala')
        for n, a in sorted(scena.items()):
            h._pune_model(a, n, 'Test/' + (n.split('_')[3] if n.count('_') > 2 else 'Scena'))
        pas('Aprind lampile')
        for i, (x, y, z, v) in enumerate(d['lamps']):
            if v > 0:
                h._lumina('Lumina_%03d' % (i + 1), h.loc(x, y - 0.06, z), 0.0, LUMENI_LAMPA * v, 1800.0, 'Lumina/Hala')
        for i, (x, y, z, r) in enumerate(d['under']):
            h._lumina('Lumina_Pod_%02d' % (i + 1), h.loc(x, y - 0.06, z), r * 57.2958, LUMENI_POD, 700.0, 'Lumina/Pod')
        pas('Karturile')
        for i, (x, y, z, r) in enumerate(d['park']):
            h._kart_expus(kart, h.loc(x, y, z), r, 'Kart_parcat_%d' % (i + 1))
        p, r = h._start(poz)
        if not h.pune_kartul(intreaba=False):
            h._kart_expus(kart, p, r, 'Kart_start', cu_pilot=True)
        unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).set_level_viewport_camera_info(
            unreal.Vector(p.x, p.y, 170), h.unghi(r, -6.0))
        pas('Camera, aer, claritate')
        try:
            _tuburile()
        except Exception as ex:
            h.atentie('tuburile: %s' % str(ex).split('\n')[0])
        try:
            _asfaltul()
        except Exception as ex:
            h.atentie('asfaltul: %s' % str(ex).split('\n')[0])
        try:
            _vopseaua()
        except Exception as ex:
            h.atentie('vopseaua: %s' % str(ex).split('\n')[0])
        try:
            _sticla()
        except Exception as ex:
            h.atentie('sticla: %s' % str(ex).split('\n')[0])
        _imagine()
        pas('Salvez')
        unreal.EditorAssetLibrary.save_directory(h.RAD, only_if_is_dirty=True, recursive=True)
        unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).save_current_level()
        h._harta_implicita(cale)
    t = 'Nivelul e gata: %s\nScena v5: %d bucati, din care %d de vopsea.' % (cale, len(scena), sum('vopsea' in n for n in scena))
    if not h._clasa('VmaxKartPawn'):
        t += '\n\nFizica nu e compilata: inchide Unreal, ruleaza Compileaza_fizica.bat, apoi VMAX > Pune kartul care se conduce.'
    if h.avertismente:
        t += '\n\n%d avertismente:\n- %s' % (len(h.avertismente), '\n- '.join(h.avertismente[:8]))
    t += '\n\nAsteapta sa se termine shaderele (dreapta jos), apoi apasa Play.'
    unreal.EditorDialog.show_message('VMAX Test', t, unreal.AppMsgType.OK)
