# Construieste nivelul VMAX Titan: importa modelele din Surse/Modele, aseaza hala, stalpii, lampile, kartul si lumina.
# Nu sterge si nu suprascrie niciodata un nivel existent: daca VMAX_Titan exista, face VMAX_Titan_2 si asa mai departe.
import json
import math
import os
import unreal

RAD = '/Game/VMAX'
SURSE = os.path.join(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()), 'Surse')
MODELE = (('VMAX_Hala.glb', 'Hala'), ('VMAX_Kart.glb', 'Kart'), ('VMAX_Pilot_Static.glb', 'Pilot'), ('VMAX_Pilot_Brate.glb', 'Pilot'))
PIESE_KART = {'Kart_Caroserie': (0, 0, 0), 'Kart_Roata_FS': (52.27, -49.6, 14.47), 'Kart_Roata_FD': (52.27, 49.6, 14.47),
              'Kart_Roata_SS': (-58.58, -49.6, 15.14), 'Kart_Roata_SD': (-58.58, 49.6, 15.14), 'Kart_Volan': (6.759, 0, 54.282)}
PIESE_PILOT = {'Pilot_Trunchi': (0, 0, 0), 'Pilot_Picioare': (0, 0, 0), 'Pilot_Casca': (-31.35, 0, 73.46)}
FARA_NANITE = ('Pod_Sticla', 'Urme_Cauciuc', 'Logo_Pista', 'Grila_', 'Linie_Sosire', 'Marcaje_')
DOSARE = (('Asfalt', 'Pista'), ('Borduri', 'Pista'), ('Parapet', 'Pista'), ('Arcuri_', 'Pista'), ('Blocuri_', 'Pista'), ('Bariere_', 'Pista'), ('Linie_', 'Pista'),
          ('Grila_', 'Pista'), ('Logo_', 'Pista'), ('Urme_', 'Pista'), ('Pod', 'Pod'), ('Hala_', 'Hala'), ('Bannere', 'Decor'), ('LED_', 'Decor'), ('Tuburi_', 'Decor'),
          ('Schela_', 'Decor'), ('Marcaje_', 'Decor'), ('Poarta_', 'Decor'))

avertismente = []


def spune(t):
    unreal.log('VMAX: ' + t)


def atentie(t):
    avertismente.append(t)
    unreal.log_warning('VMAX: ' + t)


def pune(obiect, **valori):
    """Seteaza proprietati una cate una: daca o versiune de Unreal a redenumit ceva, restul merge mai departe."""
    for k, v in valori.items():
        try:
            obiect.set_editor_property(k, v)
        except Exception as ex:
            atentie('proprietatea %s nu a putut fi setata pe %s (%s)' % (k, type(obiect).__name__, str(ex).split('\n')[0]))


def loc(x, y, z):
    """Coordonatele jocului web (metri, y in sus) -> Unreal (cm, Z in sus)."""
    return unreal.Vector(x * 100.0, z * 100.0, y * 100.0)


def unghi(yaw, pitch=0.0):
    return unreal.Rotator(roll=0.0, pitch=pitch, yaw=yaw)


# ------------------------------------------------------------------ import
def _active(dosar, clasa):
    r = {}
    for cale in unreal.EditorAssetLibrary.list_assets(dosar, recursive=True, include_folder=False):
        a = unreal.EditorAssetLibrary.load_asset(cale)
        if isinstance(a, clasa):
            r[a.get_name()] = a
    return r


def _importa(fisier, dosar):
    t = unreal.AssetImportTask()
    pune(t, filename=fisier, destination_path=dosar, automated=True, replace_existing=True, save=False)
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([t])


def _importa_interchange(fisier, dosar):
    m = unreal.InterchangeManager.get_interchange_manager_scripted()
    p = unreal.ImportAssetParameters()
    pune(p, is_automated=True)
    m.import_asset(dosar, unreal.InterchangeManager.create_source_data(fisier), p)


def _numele_din_glb(fisier):
    """Numele modelelor din fisier, ca sa stim exact ce trebuie sa apara dupa import."""
    with open(fisier, 'rb') as f:
        cap = f.read(20)
        j = json.loads(f.read(int.from_bytes(cap[12:16], 'little')))
    return [m['name'] for m in j['meshes']]


def _gaseste(nume, active):
    if nume in active:
        return active[nume]
    for n, a in active.items():                       # unele setari de import pun numele fisierului in fata
        if n.endswith('_' + nume) or n == 'SM_' + nume:
            return a
    return None


def _la_locul_lui(activ, cale):
    """Kartul si pilotul au nevoie de adrese fixe, pe care le stie si codul C++."""
    acum = activ.get_path_name().split('.')[0]
    if acum != cale:
        if unreal.EditorAssetLibrary.does_asset_exist(cale) or not unreal.EditorAssetLibrary.rename_asset(acum, cale):
            atentie('nu am putut muta %s la %s' % (acum, cale))
            return activ
    return unreal.EditorAssetLibrary.load_asset(cale)


def importa(pas):
    gasite = {}
    for fisier, dosar in MODELE:
        f, d = os.path.join(SURSE, 'Modele', fisier), RAD + '/' + dosar
        pas('Import ' + fisier + ' (poate dura cateva minute)')
        if not os.path.exists(f):
            raise RuntimeError('Lipseste fisierul ' + f)
        nume = _numele_din_glb(f)
        brate = 'Brate' in fisier
        clasa = unreal.SkeletalMesh if brate else unreal.StaticMesh
        active = _active(d, clasa) if unreal.EditorAssetLibrary.does_directory_exist(d) else {}
        lipsa = lambda: not active if brate else any(_gaseste(n, active) is None for n in nume)
        for metoda in (_importa, _importa_interchange):
            if not lipsa():
                break
            try:
                metoda(f, d)
            except Exception as ex:
                atentie('import %s prin %s: %s' % (fisier, metoda.__name__, ex))
            active = _active(d, clasa)
        if brate:
            if active:
                gasite['Pilot_Brate'] = _la_locul_lui(list(active.values())[0], d + '/Pilot_Brate')
            else:
                atentie('bratele pilotului nu s-au importat ca Skeletal Mesh')
            continue
        for n in nume:
            a = _gaseste(n, active)
            if a is None:
                atentie('modelul %s lipseste dupa import' % n)
                continue
            gasite[n] = _la_locul_lui(a, d + '/' + n) if dosar != 'Hala' else a
    return gasite


def _nanite(gasite):
    s = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem)
    for n, a in gasite.items():
        if not isinstance(a, unreal.StaticMesh):
            continue
        vrem = not n.startswith(FARA_NANITE)
        try:
            c = s.get_nanite_settings(a)
            if c.get_editor_property('enabled') != vrem:
                c.set_editor_property('enabled', vrem)
                s.set_nanite_settings(a, c, True)
        except Exception as ex:
            atentie('Nanite nu a putut fi setat (%s); porneste-l din Content Browser: selectezi modelele > Nanite > Enable' % str(ex).split('\n')[0])
            return


def _verifica_axele(gasite, poz):
    """Compara asfaltul importat cu marimea lui reala: prinde orice diferenta de axe sau de scara."""
    mn, mx = [1e9] * 3, [-1e9] * 3
    for n, a in gasite.items():
        if n.startswith('Asfalt'):
            b = a.get_bounding_box()
            for i, c in enumerate('xyz'):
                mn[i] = min(mn[i], getattr(b.min, c))
                mx[i] = max(mx[i], getattr(b.max, c))
    a0, a1 = loc(*poz['asfalt'][0]), loc(*poz['asfalt'][1])
    e = max(abs(mn[i] - getattr(a0, c)) for i, c in enumerate('xyz')), max(abs(mx[i] - getattr(a1, c)) for i, c in enumerate('xyz'))
    if max(e) > 30:
        atentie('AXELE NU SE POTRIVESC: asfaltul importat are %s .. %s cm, dar ar trebui %s .. %s. Stalpii, lampile si fizica vor fi deplasate; trimite-i lui Claude randul asta.' % (
            [round(v) for v in mn], [round(v) for v in mx], [round(a0.x), round(a0.y), round(a0.z)], [round(a1.x), round(a1.y), round(a1.z)]))
        return False
    spune('axele si scara sunt corecte (abatere %.1f cm)' % max(e))
    return True


# ------------------------------------------------------------------ nivelul
def _act():
    return unreal.get_editor_subsystem(unreal.EditorActorSubsystem)


def _pune_model(mesh, nume, dosar, pozitie=None, rotatie=None, mobil=False):
    a = _act().spawn_actor_from_class(unreal.StaticMeshActor, pozitie or unreal.Vector(0, 0, 0), rotatie or unghi(0))
    c = a.static_mesh_component
    if mobil:
        c.set_mobility(unreal.ComponentMobility.MOVABLE)
    c.set_static_mesh(mesh)
    a.set_actor_label(nume)
    a.set_folder_path('VMAX/' + dosar)
    a.set_actor_enable_collision(False)               # fizica kartului stie singura unde sunt parapetii
    return a


def _lumina(nume, p, yaw, lumeni, raza, dosar):
    a = _act().spawn_actor_from_class(unreal.RectLight, p, unghi(yaw, -90.0))
    a.set_actor_label(nume)
    a.set_folder_path('VMAX/' + dosar)
    c = a.get_component_by_class(unreal.RectLightComponent)
    c.set_mobility(unreal.ComponentMobility.MOVABLE)
    pune(c, intensity_units=unreal.LightUnits.LUMENS, intensity=lumeni, source_width=8.0, source_height=150.0, attenuation_radius=raza,
         use_temperature=True, temperature=5200.0, barn_door_angle=80.0, barn_door_length=6.0)
    return a


def _kart_expus(gasite, p, yaw, nume, cu_pilot=False):
    r = math.radians(yaw)
    piese = dict(PIESE_KART, **(PIESE_PILOT if cu_pilot else {}))
    for n, (x, y, z) in piese.items():
        if n in gasite:
            q = unreal.Vector(p.x + x * math.cos(r) - y * math.sin(r), p.y + x * math.sin(r) + y * math.cos(r), p.z + z)
            _pune_model(gasite[n], nume + '_' + n.split('_', 1)[1], 'Karturi/' + nume, q, unghi(yaw))
    if cu_pilot and 'Pilot_Brate' in gasite:
        a = _act().spawn_actor_from_object(gasite['Pilot_Brate'], p, unghi(yaw))
        a.set_actor_label(nume + '_Brate')
        a.set_folder_path('VMAX/Karturi/' + nume)


def _atmosfera():
    v = _act().spawn_actor_from_class(unreal.PostProcessVolume, unreal.Vector(0, 0, 0), unghi(0))
    v.set_actor_label('Imagine (expunere, bloom)')
    v.set_folder_path('VMAX/Lumina')
    pune(v, unbound=True)
    s = v.get_editor_property('settings')
    for k, x in dict(auto_exposure_method=unreal.AutoExposureMethod.AEM_HISTOGRAM, auto_exposure_min_brightness=3.5, auto_exposure_max_brightness=6.0, auto_exposure_bias=0.0,
                     auto_exposure_speed_up=2.0, auto_exposure_speed_down=1.5, bloom_intensity=0.45, vignette_intensity=0.25, motion_blur_amount=0.35, film_grain_intensity=0.08,
                     lumen_scene_lighting_quality=1.0, lumen_final_gather_quality=1.0, lumen_reflection_quality=1.0).items():
        pune(s, **{'override_' + k: True, k: x})
    pune(v, settings=s)
    f = _act().spawn_actor_from_class(unreal.ExponentialHeightFog, unreal.Vector(0, 0, 0), unghi(0))
    f.set_actor_label('Aer (ceata foarte fina)')
    f.set_folder_path('VMAX/Lumina')
    c = f.get_component_by_class(unreal.ExponentialHeightFogComponent)
    pune(c, fog_density=0.004, fog_height_falloff=0.02)


def _start(poz):
    s = poz['start']
    return loc(s[0], s[1] + 0.03, s[2]), s[3]


def _nivel_nou():
    baza, i, cale = RAD + '/Harti/VMAX_Titan', 1, RAD + '/Harti/VMAX_Titan'
    while unreal.EditorAssetLibrary.does_asset_exist(cale):
        i += 1
        cale = '%s_%d' % (baza, i)
    if not unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).new_level(cale):
        raise RuntimeError('Nu am putut crea nivelul ' + cale)
    return cale


def _harta_implicita(cale):
    """Proiectul se deschide de acum direct in hala."""
    ini = os.path.join(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_config_dir()), 'DefaultEngine.ini')
    try:
        with open(ini, encoding='utf-8') as f:
            t = f.read()
        if 'EditorStartupMap' not in t:
            h = cale + '.' + cale.split('/')[-1]
            with open(ini, 'a', encoding='utf-8') as f:
                f.write('\n[/Script/EngineSettings.GameMapsSettings]\nEditorStartupMap=%s\nGameDefaultMap=%s\n' % (h, h))
    except OSError as ex:
        atentie('nu am putut seta harta de pornire (%s): Project Settings > Maps & Modes' % ex)


def construieste():
    del avertismente[:]
    with open(os.path.join(SURSE, 'pozitii.json'), encoding='utf-8') as f:
        poz = json.load(f)
    with unreal.ScopedSlowTask(11, 'VMAX Titan') as bara:
        bara.make_dialog(True)

        def pas(t):
            spune(t)
            bara.enter_progress_frame(1, t)

        gasite = importa(pas)
        if not any(n.startswith('Asfalt') for n in gasite):
            raise RuntimeError('Hala nu s-a importat. Vezi mesajele din Output Log.')
        pas('Nanite')
        _nanite(gasite)
        pas('Verific axele')
        _verifica_axele(gasite, poz)
        pas('Nivel nou')
        cale = _nivel_nou()
        pas('Asez hala')
        repetate = {'Stalp_Hala': 'stalpi', 'Lampa': 'lampi', 'Lampa_Pod': 'lampi_pod'}
        for n, a in gasite.items():
            if n in repetate:
                for i, (x, y, z, r) in enumerate(poz[repetate[n]]):
                    _pune_model(a, '%s_%02d' % (n, i + 1), 'Stalpi' if n == 'Stalp_Hala' else 'Lampi', loc(x, y, z), unghi(r))
            elif not n.startswith(('Kart_', 'Pilot_')):
                _pune_model(a, n, next((d for p, d in DOSARE if n.startswith(p)), 'Decor'))
        pas('Aprind lampile')
        for i, (x, y, z, r) in enumerate(poz['lampi']):
            _lumina('Lumina_%02d' % (i + 1), loc(x, y - 0.06, z), r, 9000.0, 1800.0, 'Lumina/Hala')
        for i, (x, y, z, r) in enumerate(poz['lampi_pod']):
            _lumina('Lumina_Pod_%02d' % (i + 1), loc(x, y - 0.06, z), r, 1700.0, 700.0, 'Lumina/Pod')
        _atmosfera()
        pas('Karturile')
        for i, (x, y, z, r) in enumerate(poz['karturi_parcate']):
            _kart_expus(gasite, loc(x, y, z), r, 'Kart_parcat_%d' % (i + 1))
        p, r = _start(poz)
        if not pune_kartul(intreaba=False):
            _kart_expus(gasite, p, r, 'Kart_start', cu_pilot=True)
            q = math.radians(r)
            s = _act().spawn_actor_from_class(unreal.PlayerStart, unreal.Vector(p.x - 450 * math.cos(q), p.y - 450 * math.sin(q), 170), unghi(r, -8.0))
            s.set_folder_path('VMAX')
        unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).set_level_viewport_camera_info(
            unreal.Vector(p.x - 420 * math.cos(math.radians(r)), p.y - 420 * math.sin(math.radians(r)), 170), unghi(r, -8.0))
        pas('Salvez')
        unreal.EditorAssetLibrary.save_directory(RAD, only_if_is_dirty=True, recursive=True)
        unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).save_current_level()
        _harta_implicita(cale)
    t = 'Hala e gata: %d modele, %d lampi.' % (len(gasite), len(poz['lampi']) + len(poz['lampi_pod']))
    if avertismente:
        t += '\n\n%d avertismente:\n- %s' % (len(avertismente), '\n- '.join(avertismente[:8]))
    t += '\n\nLa prima deschidere Unreal compileaza shaderele (dreapta jos). Imaginea arata cum trebuie abia dupa ce termina.'
    unreal.EditorDialog.show_message('VMAX Titan', t, unreal.AppMsgType.OK)


# ------------------------------------------------------------------ kartul care se conduce
def _clasa(nume):
    try:
        return unreal.load_class(None, '/Script/VMAXKart.' + nume)
    except Exception:
        return None


def _karturi():
    c = _clasa('VmaxKartPawn')
    return [a for a in _act().get_all_level_actors() if c and a.get_class() == c]


def _kart(eticheta, **valori):
    with open(os.path.join(SURSE, 'pozitii.json'), encoding='utf-8') as f:
        p, r = _start(json.load(f))
    a = _act().spawn_actor_from_class(_clasa('VmaxKartPawn'), p, unghi(r))
    a.set_actor_label(eticheta)
    a.set_folder_path('VMAX/Karturi')
    pune(a, **valori)
    return a


def pune_kartul(intreaba=True):
    if not _clasa('VmaxKartPawn'):
        if intreaba:
            unreal.EditorDialog.show_message('VMAX Titan', 'Fizica nu e compilata inca.\n\nInchide Unreal, ruleaza Compileaza_fizica.bat din dosarul proiectului, apoi deschide din nou.', unreal.AppMsgType.OK)
        return False
    if any(a.get_editor_property('auto_possess_player') == unreal.AutoReceiveInput.PLAYER0 for a in _karturi()):
        if intreaba:
            unreal.EditorDialog.show_message('VMAX Titan', 'Kartul e deja in nivel. Apasa Play.', unreal.AppMsgType.OK)
        return True
    for a in _act().get_all_level_actors():           # kartul de decor de la start face loc celui adevarat
        if str(a.get_folder_path()) == 'VMAX/Karturi/Kart_start':
            _act().destroy_actor(a)
    _kart('Kart_jucator', auto_possess_player=unreal.AutoReceiveInput.PLAYER0)
    lume = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
    pune(lume.get_world_settings(), default_game_mode=_clasa('VmaxGameMode'))
    if intreaba:
        unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).save_current_level()
        unreal.EditorDialog.show_message('VMAX Titan', 'Kartul e pe linie. Apasa Play (Alt+P).\n\nW S A D, Shift = boost, C = camera, R = de la capat, T = asistat / pur.', unreal.AppMsgType.OK)
    return True


def adversar():
    if not pune_kartul(intreaba=False):
        return pune_kartul()
    n = sum(1 for a in _karturi() if a.get_editor_property('pilot_automat'))
    # numele din Python al proprietatilor: bPilotAutomat -> pilot_automat, MetriFataDeStart -> metri_fata_de_start
    _kart('Kart_adversar_%d' % (n + 1), pilot_automat=True, ritm=max(0.7, 0.94 - 0.03 * n), metri_fata_de_start=-24.0 + 6.0 * n)
    return True


def verifica():
    del avertismente[:]
    r = []
    for fisier, dosar in MODELE:
        f = os.path.join(SURSE, 'Modele', fisier)
        nume, brate = _numele_din_glb(f), 'Brate' in fisier
        a = _active(RAD + '/' + dosar, unreal.SkeletalMesh if brate else unreal.StaticMesh) if unreal.EditorAssetLibrary.does_directory_exist(RAD + '/' + dosar) else {}
        ok = len(a) if brate else sum(1 for n in nume if _gaseste(n, a))
        r.append('%s: %d din %d modele' % (fisier, min(ok, len(nume)), len(nume)))
        if dosar == 'Hala' and ok:
            with open(os.path.join(SURSE, 'pozitii.json'), encoding='utf-8') as g:
                r.append('Axe si scara: ' + ('corecte' if _verifica_axele({n: _gaseste(n, a) for n in nume if _gaseste(n, a)}, json.load(g)) else 'GRESITE, vezi Output Log'))
    r.append('Fizica kartului: ' + ('compilata' if _clasa('VmaxKartPawn') else 'necompilata'))
    unreal.EditorDialog.show_message('VMAX Titan', '\n'.join(r), unreal.AppMsgType.OK)
