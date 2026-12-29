# Ruleaza singur cand se deschide proiectul: adauga meniul VMAX si, prima data, propune construirea halei.
import unreal
import vmax_hala

_stare = {'t': 0.0, 'cb': None}


def _meniu():
    m = unreal.ToolMenus.get()
    bara = m.find_menu('LevelEditor.MainMenu')
    if not bara:
        return
    sub = bara.add_sub_menu(bara.get_name(), 'VMAX', 'VMAX', 'VMAX')
    for nume, text, ajutor, cmd in (
        ('VmaxTestLumina', 'VMAX Test: aplica lumina noua', 'Tuburi aprinse si expunere, pe nivelul deschis', 'import importlib, vmax_test; importlib.reload(vmax_test); vmax_test.lumina()'),
        ('VmaxTest', 'Construieste nivelul VMAX Test (grafica noua)', 'Pista si hala exact ca in jocul de test, cu kartul V10', 'import vmax_test; vmax_test.construieste()'),
        ('VmaxHala', 'Construieste hala', 'Importa modelele si face un nivel nou cu pista, lumini si kart', 'import vmax_hala; vmax_hala.construieste()'),
        ('VmaxKart', 'Pune kartul care se conduce', 'Dupa ce ai compilat fizica (Compileaza_fizica.bat)', 'import vmax_hala; vmax_hala.pune_kartul()'),
        ('VmaxAdversar', 'Adauga un adversar', 'Un kart care se conduce singur', 'import vmax_hala; vmax_hala.adversar()'),
        ('VmaxImagineMax', 'Imagine: calitate maxima', 'Materiale noi, lumina alba, expunere corecta, rezolutie intreaga', 'import vmax_imagine; vmax_imagine.imagine("max")'),
        ('VmaxImagineRapid', 'Imagine: mai rapida', 'Aceeasi imagine, mai putin detaliu, mai multe cadre pe secunda', 'import vmax_imagine; vmax_imagine.imagine("rapid")'),
        ('VmaxVerifica', 'Verifica proiectul', 'Spune ce s-a importat si ce lipseste', 'import vmax_hala; vmax_hala.verifica()'),
    ):
        e = unreal.ToolMenuEntry(name=nume, type=unreal.MultiBlockType.MENU_ENTRY)
        e.set_label(text)
        e.set_tool_tip(ajutor)
        e.set_string_command(unreal.ToolMenuStringCommandType.PYTHON, '', cmd)
        sub.add_menu_entry('VMAX', e)
    m.refresh_all_widgets()


def _prima_data(dt):
    # asteptam sa termine editorul de incarcat, apoi intrebam o singura data
    _stare['t'] += dt
    if _stare['t'] < 4 or unreal.AssetRegistryHelpers.get_asset_registry().is_loading_assets():
        return
    unreal.unregister_slate_post_tick_callback(_stare['cb'])
    if unreal.EditorAssetLibrary.does_directory_exist('/Game/VMAX/Test_v4'):
        return
    r = unreal.EditorDialog.show_message('VMAX Titan', 'Nivelul cu grafica din VMAX Test nu e construit inca. Il construiesc acum?\n\nDureaza cateva minute. Se poate face oricand si din meniul VMAX, sus.', unreal.AppMsgType.YES_NO)
    if r == unreal.AppReturnType.YES:
        import vmax_test
        vmax_test.construieste()


if not unreal.SystemLibrary.is_running_commandlet() if hasattr(unreal.SystemLibrary, 'is_running_commandlet') else True:
    try:
        _meniu()
        _stare['cb'] = unreal.register_slate_post_tick_callback(_prima_data)
    except Exception as ex:
        unreal.log_warning('VMAX: meniul nu a putut fi adaugat (%s). Scrie in consola Python: import vmax_hala; vmax_hala.construieste()' % ex)
