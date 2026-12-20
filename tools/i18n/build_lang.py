import json, re, sys
sys.path.insert(0,'.')
from content import PRAYERS, FEEL, FEELK
L=['es','pt','ru','fr']
def parse(fn):
    out=[]
    for blk in open(fn).read().strip().split('\n\n'):
        d={}
        for line in blk.strip().split('\n'):
            k,v=line.split(': ',1); d[k]=v
        assert set(d)=={'en',*L}, (fn,blk[:80])
        out.append(d)
    return out
rows=parse('s1.txt')+parse('s2.txt')+parse('s3.txt')+parse('s4.txt')
seen={}
for r in rows:
    if r['en'] in seen: print('DUP',r['en'])
    seen[r['en']]=1
V=json.load(open('verses_l10n.json'))
R=json.load(open('refs.json'))
EN_BOOKS=[b['n'] for b in R['BK']]
def fixcaps(s):
    # Drop-cap convention in the source text: "ALABAD á Jehová" -> "Alabad á Jehová"
    return re.sub(r'^([A-ZÁÉÍÓÚÑ])([A-ZÁÉÍÓÚÑ]+)\b', lambda m: m.group(1)+m.group(2).lower(), s)
def cleanv(s):
    s=re.sub(r'^\[[^\]]*\]\s*','',s); s=s.replace('[','').replace(']','')
    s=fixcaps(s.strip())
    return s[0].upper()+s[1:] if s else s
HTML={
 "Good <em>morning</em>":["Buenos <em>días</em>","Bom <em>dia</em>","Доброе <em>утро</em>","<em>Bonjour</em>"],
 "Good <em>afternoon</em>":["Buenas <em>tardes</em>","Boa <em>tarde</em>","Добрый <em>день</em>","Bon <em>après-midi</em>"],
 "Good <em>evening</em>":["Buenas <em>noches</em>","Boa <em>noite</em>","Добрый <em>вечер</em>","<em>Bonsoir</em>"],
 "Today’s <em>devotional</em>":["Devocional <em>de hoy</em>","Devocional <em>de hoje</em>","Размышление <em>дня</em>","Méditation <em>du jour</em>"],
 "How are you <em>feeling</em>?":["¿Cómo te <em>sientes</em>?","Como você está se <em>sentindo</em>?","Как вы себя <em>чувствуете</em>?","Comment vous <em>sentez</em>-vous ?"],
 "Your <em>journeys</em>":["Tus <em>caminos</em>","Suas <em>jornadas</em>","Ваши <em>пути</em>","Vos <em>parcours</em>"],
 "Need someone <em>now</em>?":["¿Necesitas a alguien <em>ahora</em>?","Precisa de alguém <em>agora</em>?","Нужна помощь <em>сейчас</em>?","Besoin de quelqu’un <em>maintenant</em> ?"],
 "Talk with <em>God</em>":["Habla con <em>Dios</em>","Fale com <em>Deus</em>","Беседа с <em>Богом</em>","Parler avec <em>Dieu</em>"],
 'When everything feels <em style="color:#f3e2bf">unsettled</em>':['Cuando todo se siente <em style="color:#f3e2bf">inestable</em>','Quando tudo parece <em style="color:#f3e2bf">instável</em>','Когда всё <em style="color:#f3e2bf">неспокойно</em>','Quand tout semble <em style="color:#f3e2bf">instable</em>'],
 "Prayers for <em>today</em>":["Oraciones para <em>hoy</em>","Orações para <em>hoje</em>","Молитвы на <em>сегодня</em>","Prières pour <em>aujourd’hui</em>"],
 "Your own <em>prayer</em>":["Tu propia <em>oración</em>","Sua própria <em>oração</em>","Ваша <em>молитва</em>","Votre propre <em>prière</em>"],
 "The <em>Bible</em>":["La <em>Biblia</em>","A <em>Bíblia</em>","<em>Библия</em>","La <em>Bible</em>"],
 "<em>Search</em>":["<em>Buscar</em>","<em>Pesquisar</em>","<em>Поиск</em>","<em>Rechercher</em>"],
 "Read <em>offline</em>":["Leer <em>sin conexión</em>","Ler <em>offline</em>","Читать <em>без интернета</em>","Lire <em>hors ligne</em>"],
 "Saved for <em>offline</em>":["Guardada <em>sin conexión</em>","Salva para <em>offline</em>","Сохранено <em>для офлайна</em>","Gardée <em>hors ligne</em>"],
 "Study <em>the Bible</em>":["Estudia <em>la Biblia</em>","Estude <em>a Bíblia</em>","Изучайте <em>Библию</em>","Étudier <em>la Bible</em>"],
 "Start with a <em>topic</em>":["Empieza por un <em>tema</em>","Comece por um <em>tema</em>","Начните с <em>темы</em>","Commencez par un <em>thème</em>"],
 "Kept <em>close</em>":["Siempre <em>cerca</em>","Sempre <em>perto</em>","Всегда <em>рядом</em>","Tout <em>près</em>"],
 "Saved <em>verses</em>":["Versículos <em>guardados</em>","Versículos <em>salvos</em>","Сохранённые <em>стихи</em>","Versets <em>gardés</em>"],
 "Highlights &amp; <em>notes</em>":["Resaltados y <em>notas</em>","Destaques e <em>notas</em>","Выделения и <em>заметки</em>","Surlignages et <em>notes</em>"],
 "If you need <em>someone</em> now":["Si necesitas a <em>alguien</em> ahora","Se você precisa de <em>alguém</em> agora","Если вам <em>нужна помощь</em> сейчас","Si vous avez besoin de <em>quelqu’un</em> maintenant"],
}
# Plain-text forms (the collapsed title in the top bar reads the heading's text).
PLAIN={}
for k,v in HTML.items():
    pk=re.sub(r'<[^>]+>','',k).replace('&amp;','&')
    PLAIN[pk]=[re.sub(r'<[^>]+>','',x).replace('&amp;','&') for x in v]
# Patterns: [regex, es, pt, ru, fr]. {1} group, {r1} localized reference, {b1} localized book, {t1} translated string.
PAT=[
 [r"^(\d+) of (\d+) days complete$","{1} de {2} días completados","{1} de {2} dias concluídos","Пройдено дней: {1} из {2}","{1} jours sur {2} terminés"],
 [r"^(\d+) days$","{1} días","{1} dias","{1} дней","{1} jours"],
 [r"^(\d+)-day journey$","Camino de {1} días","Jornada de {1} dias","Путь на {1} дней","Parcours de {1} jours"],
 [r"^Complete day (\d+)$","Completar el día {1}","Concluir o dia {1}","Завершить день {1}","Terminer le jour {1}"],
 [r"^Day (\d+) complete, saved to journal$","Día {1} completado, guardado en el diario","Dia {1} concluído, salvo no diário","День {1} пройден, сохранено в дневник","Jour {1} terminé, enregistré dans le journal"],
 [r"^Day (\d+) complete$","Día {1} completado","Dia {1} concluído","День {1} пройден","Jour {1} terminé"],
 [r"^Day (\d+), complete$","Día {1}, completado","Dia {1}, concluído","День {1}, пройден","Jour {1}, terminé"],
 [r"^Day (\d+)$","Día {1}","Dia {1}","День {1}","Jour {1}"],
 [r"^Day (\d+) · (.+)$","Día {1} · {2}","Dia {1} · {2}","День {1} · {2}","Jour {1} · {2}"],
 [r"^(.+), day (\d+)$","{t1}, día {2}","{t1}, dia {2}","{t1}, день {2}","{t1}, jour {2}"],
 [r"^One minute · (.+)$","Un minuto · {r1}","Um minuto · {r1}","Одна минута · {r1}","Une minute · {r1}"],
 [r"^Voice: (.+)$","Voz: {t1}","Voz: {t1}","Голос: {t1}","Voix : {t1}"],
 [r"^Preview: (.+)$","Escuchar: {t1}","Ouvir: {t1}","Прослушать: {t1}","Écouter : {t1}"],
 [r"^Preview (.+)$","Escuchar {t1}","Ouvir {t1}","Прослушать: {t1}","Écouter {t1}"],
 [r"^(.+) · natural voice$","{1} · voz natural","{1} · voz natural","{1} · естественный голос","{1} · voix naturelle"],
 [r"^Read (.+) in the Bible$","Leer {r1} en la Biblia","Ler {r1} na Bíblia","Читать {r1} в Библии","Lire {r1} dans la Bible"],
 [r"^Read (.+) in context$","Leer {r1} en contexto","Ler {r1} no contexto","Читать {r1} в контексте","Lire {r1} en contexte"],
 [r"^Read (.+)$","Leer {r1}","Ler {r1}","Читать {r1}","Lire {r1}"],
 [r"^(.+) chapter (\d+)$","{b1}, capítulo {2}","{b1}, capítulo {2}","{b1}, глава {2}","{b1}, chapitre {2}"],
 [r"^Highlight and note for (.+)$","Resaltado y nota de {r1}","Destaque e nota de {r1}","Выделение и заметка: {r1}","Surlignage et note pour {r1}"],
 [r"^Open (.+) to edit$","Abrir {r1} para editar","Abrir {r1} para editar","Открыть {r1} для правки","Ouvrir {r1} pour modifier"],
 [r"^Remove (.+) highlight$","Quitar el resaltado de {r1}","Remover o destaque de {r1}","Убрать выделение {r1}","Retirer le surlignage de {r1}"],
 [r"^, (\w+ highlight)(, has a note)?$",", {t1}{t2}",", {t1}{t2}",", {t1}{t2}",", {t1}{t2}"],
 [r"^, has a note$",", tiene una nota",", tem uma nota",", есть заметка",", avec une note"],
 [r"^Saving (\d+) of (\d+) books…$","Guardando {1} de {2} libros…","Salvando {1} de {2} livros…","Сохранение: {1} из {2} книг…","Enregistrement de {1} livres sur {2}…"],
 [r"^Saving (.+) \((\d+) of (\d+) books done\)…$","Guardando {b1} ({2} de {3} libros listos)…","Salvando {b1} ({2} de {3} livros prontos)…","Сохраняется {b1} (готово {2} из {3} книг)…","Enregistrement de {b1} ({2} livres sur {3})…"],
 [r"^(\d+) of (\d+) books saved\. Resume anytime\.$","{1} de {2} libros guardados. Reanuda cuando quieras.","{1} de {2} livros salvos. Retome quando quiser.","Сохранено книг: {1} из {2}. Продолжите в любое время.","{1} livres sur {2} enregistrés. Reprenez quand vous voulez."],
 [r"^Download (KJV|WEB)$","Descargar {1}","Baixar {1}","Скачать {1}","Télécharger la {1}"],
 [r"^Download the whole (KJV|WEB)$","Descarga la {1} completa","Baixe a {1} inteira","Скачать {1} целиком","Télécharger toute la {1}"],
 [r"^Downloading the (KJV|WEB)$","Descargando la {1}","Baixando a {1}","Скачивается {1}","Téléchargement de la {1}"],
 [r"^Every chapter of the (KJV|WEB) opens without a connection\.$","Todos los capítulos de la {1} se abren sin conexión.","Todos os capítulos da {1} abrem sem conexão.","Все главы {1} открываются без интернета.","Tous les chapitres de la {1} s’ouvrent sans connexion."],
 [r"^(KJV|WEB) download$","Descarga de la {1}","Download da {1}","Загрузка {1}","Téléchargement de la {1}"],
 [r"^The (KJV|WEB) is downloading now\. You can download this version when it finishes\.$","La {1} se está descargando. Podrás descargar esta versión cuando termine.","A {1} está sendo baixada. Você pode baixar esta versão quando terminar.","Сейчас скачивается {1}. Эту версию можно будет скачать после.","La {1} est en cours de téléchargement. Vous pourrez télécharger cette version ensuite."],
 [r"^Uses about ([\d.]+) MB of storage on this device, kept by your browser\. Free, no account\. Your journal, saved verses and highlights are stored separately and are not affected\.$","Ocupa unos {1} MB en este dispositivo y la guarda tu navegador. Gratis, sin cuenta. Tu diario, tus versículos guardados y tus resaltados se guardan aparte y no se ven afectados.","Ocupa cerca de {1} MB neste dispositivo, guardados pelo navegador. Grátis, sem conta. Seu diário, versículos salvos e destaques ficam separados e não são afetados.","Занимает около {1} МБ на этом устройстве, хранится браузером. Бесплатно, без учётной записи. Дневник, сохранённые стихи и выделения хранятся отдельно и не затрагиваются.","Utilise environ {1} Mo sur cet appareil, gardés par votre navigateur. Gratuit, sans compte. Votre journal, vos versets gardés et vos surlignages sont stockés à part et ne sont pas touchés."],
 [r"^(KJV|WEB) saved for offline reading$","{1} guardada para leer sin conexión","{1} salva para leitura offline","{1} сохранена для чтения без интернета","{1} gardée pour la lecture hors ligne"],
 [r"^(KJV|WEB) download removed$","Descarga de la {1} quitada","Download da {1} removido","Загрузка {1} удалена","Téléchargement de la {1} retiré"],
 [r"^Remove the downloaded (KJV|WEB) from this device\? Chapters you have already read stay saved\.$","¿Quitar la {1} descargada de este dispositivo? Los capítulos que ya leíste siguen guardados.","Remover a {1} baixada deste dispositivo? Os capítulos que você já leu continuam salvos.","Удалить скачанную {1} с этого устройства? Прочитанные главы останутся.","Retirer la {1} téléchargée de cet appareil ? Les chapitres déjà lus restent gardés."],
 [r"^The download could not continue \(error (\d+)\)\. Tap Resume to try again\.$","La descarga no pudo continuar (error {1}). Toca Reanudar para intentarlo de nuevo.","O download não pôde continuar (erro {1}). Toque em Retomar para tentar de novo.","Загрузка не смогла продолжиться (ошибка {1}). Нажмите «Продолжить», чтобы попробовать снова.","Le téléchargement n’a pas pu continuer (erreur {1}). Touchez Reprendre pour réessayer."],
 [r"^Reminder set for (.+)$","Recordatorio a las {1}","Lembrete às {1}","Напоминание на {1}","Rappel à {1}"],
 [r"^(\d+) people$","{1} personas","{1} pessoas","Людей: {1}","{1} personnages"],
 [r"^(\d+) people of the Bible, with key verses$","{1} personas de la Biblia, con versículos clave","{1} pessoas da Bíblia, com versículos-chave","Люди Библии ({1}) и ключевые стихи","{1} personnages de la Bible, avec des versets clés"],
 [r"^(\d+) places, from Ur to Rome$","{1} lugares, de Ur a Roma","{1} lugares, de Ur a Roma","Места ({1}): от Ура до Рима","{1} lieux, d’Ur à Rome"],
 [r"^(\d+) topics, from peace to rest$","{1} temas, de la paz al descanso","{1} temas, da paz ao descanso","Темы ({1}): от мира до покоя","{1} thèmes, de la paix au repos"],
 [r"^Loading (.+)…$","Cargando {r1}…","Carregando {r1}…","Загрузка: {r1}…","Chargement de {r1}…"],
 [r"^Verse (\d+)$","Versículo {1}","Versículo {1}","Стих {1}","Verset {1}"],
 [r"^Map: (.+)$","Mapa: {1}","Mapa: {1}","Карта: {1}","Carte : {1}"],
 [r"^Also called (.+)$","También llamado {1}","Também chamado {1}","Также: {1}","Aussi appelé {1}"],
 [r"^(.+), open place details$","{1}, ver detalles del lugar","{1}, ver detalhes do lugar","{1}, подробнее о месте","{1}, voir les détails du lieu"],
 [r"^(\d+:\d\d) left$","quedan {1}","faltam {1}","осталось {1}","encore {1}"],
 [r"^One time, about (\d+) MB\. Best on Wi.Fi\.$","Una sola vez, unos {1} MB. Mejor con wifi.","Uma vez só, cerca de {1} MB. Melhor no Wi‑Fi.","Один раз, около {1} МБ. Лучше по Wi‑Fi.","Une seule fois, environ {1} Mo. De préférence en Wi‑Fi."],
 [r"^(King James Version|World English Bible), public domain\. Text via bible-api\.com\.$","{1}, dominio público (inglés). Texto vía bible-api.com.","{1}, domínio público (inglês). Texto via bible-api.com.","{1}, общественное достояние (английский). Текст через bible-api.com.","{1}, domaine public (anglais). Texte via bible-api.com."],
 [r"^(King James Version|World English Bible), public domain\. Downloaded for offline reading\.$","{1}, dominio público (inglés). Descargada para leer sin conexión.","{1}, domínio público (inglês). Baixada para leitura offline.","{1}, общественное достояние (английский). Скачано для чтения без интернета.","{1}, domaine public (anglais). Téléchargée pour la lecture hors ligne."],
 [r"^(King James Version|World English Bible), public domain\.$","{1}, dominio público (inglés).","{1}, domínio público (inglês).","{1}, общественное достояние (английский).","{1}, domaine public (anglais)."],
 [r"^(OT|NT) – (.+)$","{t1} – {b2}","{t1} – {b2}","{t1} – {b2}","{t1} – {b2}"],
 [r"^(.+) · KJV$","{r1} · KJV","{r1} · KJV","{r1} · KJV","{r1} · KJV"],
 [r"^(.+) \((KJV|WEB)\)$","{r1} ({2})","{r1} ({2})","{r1} ({2})","{r1} ({2})"],
 [r"^((?:[1-3] )?[A-Z][a-z]+(?: of [A-Z][a-z]+| [A-Z][a-z]+)? \d+(?::\d+(?:[-–]\d+)?)?)$","{r1}","{r1}","{r1}","{r1}"],
]
EXTRA={"OT":["AT","AT","ВЗ","AT"],"NT":["NT","NT","НЗ","NT"],"Amber":["Ámbar","Âmbar","Янтарь","Ambre"],"Gold":["Dorado","Dourado","Золото","Doré"],"Stone":["Piedra","Pedra","Камень","Pierre"],
 ", has a note":[", tiene una nota",", tem uma nota",", есть заметка",", avec une note"],
 "Good morning":PLAIN["Good morning"],"Good afternoon":PLAIN["Good afternoon"],"Good evening":PLAIN["Good evening"]}
BIB={"es":["Reina-Valera 1909","RVA"],"pt":["Almeida 1911","ALM"],"ru":["Синодальный перевод","СП"],"fr":["Louis Segond 1910","LSG"]}
for i,l in enumerate(L):
    ui={}
    for r in rows: ui[r['en']]=r[l]
    for k,v in PLAIN.items(): ui.setdefault(k,v[i])
    for k,v in EXTRA.items(): ui[k]=v[i]
    bn=V[l]['books']
    for j,b in enumerate(EN_BOOKS): ui.setdefault(b,bn[j])
    ui.setdefault('Psalm',bn[18])
    verses={k:[a,cleanv(b)] for k,(a,b) in V[l]['verses'].items() if b}
    pack={"ui":ui,"html":{k:v[i] for k,v in HTML.items()},"re":[[p[0],p[1+i]] for p in PAT],
          "books":bn,"bible":{"n":BIB[l][0],"ab":BIB[l][1]},"verses":verses,
          "prayers":PRAYERS[l],"feel":FEEL[l],"feelK":FEELK[l]}
    js="/* The Bible Companion: %s strings, Bible book names, featured verses (%s, public domain via api.getbible.net, built ahead of time), guided prayers. Generated by tools/i18n/build_lang.py. */\nI18N.add(%s, %s);\n"%(l,BIB[l][0],json.dumps(l),json.dumps(pack,ensure_ascii=False,separators=(',',':')))
    open('../../www/js/lang/%s.js'%l,'w').write(js)
    print(l,len(js),len(ui),len(verses))
