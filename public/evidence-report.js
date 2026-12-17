/* Shared report composer: references select existing records, not generated claims.
 * Loaded in browser and server. No network, source execution or provider calls. */
(function(root){
'use strict';
const statuses=new Set(['issue','risk','protected','expected','inconclusive','context']);
const clip=(v,n)=>typeof v==='string'?v.slice(0,n):'';
const isRepositoryFinding=f=>/^gh-/.test(f?.id||'')||/^GitHub\s*\//i.test(f?.title||'');
const isRepositoryCase=c=>Boolean(c?.github||(Array.isArray(c?.findings)&&c.findings.some(isRepositoryFinding)));
function assessment(f){
 if(statuses.has(f?.assessment))return f.assessment;
 if(isRepositoryFinding(f))return ['warning','error','unknown'].includes(f?.severity)?'inconclusive':'context';
 return f?.severity==='error'?'issue':f?.severity==='warning'?'risk':f?.severity==='unknown'?'inconclusive':'context';
}
function records(findings,{legacy=false,preserveRefs=false}={}){
 return (Array.isArray(findings)?findings:[]).slice(0,80).map((f,i)=>{
  const ref=preserveRefs&&/^E[1-9]\d*$/.test(f?.ref||'')?f.ref:'E'+(i+1);
  let a=assessment(f);
  if(legacy&&isRepositoryFinding(f)&&['risk','issue','protected'].includes(a))a='inconclusive';
  const locations=Array.isArray(f?.locations)?f.locations.filter(x=>x&&typeof x.path==='string'&&/^[\w./@-]{1,150}$/.test(x.path)&&!x.path.split('/').some(p=>p==='.'||p==='..'||!p)&&Number.isSafeInteger(x.line)&&x.line>0).slice(0,12):[];
  return {ref,id:clip(f?.id,200),severity:clip(f?.severity,20),title:clip(f?.title,200),assessment:a,diagnostic:f?.diagnostic&&typeof f.diagnostic==='object'?{kind:clip(f.diagnostic.kind,20),status:f.diagnostic.status,empty:f.diagnostic.empty===true,conditional:f.diagnostic.conditional===true,inCatch:f.diagnostic.inCatch===true,rethrows:f.diagnostic.rethrows===true,returns:f.diagnostic.returns===true,notice:f.diagnostic.notice===true,operations:Array.isArray(f.diagnostic.operations)?f.diagnostic.operations.filter(x=>['await','url','fetch','json','storage'].includes(x)).slice(0,5):[],codes:Array.isArray(f.diagnostic.codes)?f.diagnostic.codes.filter(x=>Number.isInteger(x)&&x>=400&&x<=599).slice(0,20):[]}:undefined,evidence:clip(f?.evidence,1800).replace(/\berror L(?=\d)/g,'catch L'),action:clip(f?.action,500),impact:clip(f?.impact,450),verification:clip(f?.verification,450),locations,check:clip(f?.check,60)};
 });
}
// Canonical diagnostic catalogue. Each entry is an explanation, plausible cause,
// conditional impact and a reproducible verification step, not an inferred incident.
const ru={};
const pair=(en,translated)=>(ru[en]=translated,en);
const rule=(re,ex,cause,impact,verify)=>({re,explanation:pair(...ex),cause:pair(...cause),impact:pair(...impact),verification:pair(...verify)});
const rules=[
 rule(/local module relationships|module contract coverage|static entry references/i,
 ['An import or asset reference describes how files are linked; it is not an observed error.','Импорт или ссылка на ресурс показывает связь файлов; сама по себе связь не является ошибкой.'],
 ['The entry file depends on another module or asset.','Входной файл зависит от другого модуля или ресурса.'],
 ['If resolution or exports differ from the build configuration, loading can fail before the interface appears.','Если разрешение путей или экспортов отличается от конфигурации сборки, загрузка может завершиться сбоем до появления интерфейса.'],
 ['Compare each listed import with its target and exports; run the production build and open the affected page.','Сопоставьте каждый указанный импорт с целевым файлом и экспортами; выполните production-сборку и откройте затронутую страницу.']),
 rule(/implementation control locations/i,
 ['These are locations of authorization, validation, rate limiting, timeout or exception-handler markers, not errors. A catch marker means an exception handler exists.','Это места авторизации, валидации, ограничения запросов, таймаутов или обработки исключений, а не ошибки. Маркер catch означает наличие обработчика исключений.'],
 ['Names and syntax were matched; the condition and its behavior at runtime have not been established.','Совпали имена или синтаксические конструкции; правильность условий и поведение при выполнении не установлены.'],
 ['An incorrect guard could reject legitimate requests or allow invalid ones; a handler could conceal failures. Neither has been demonstrated here.','Неверная проверка может отклонять допустимые запросы или пропускать некорректные; обработчик может скрывать сбои. Здесь ни один из этих сценариев не доказан.'],
 ['At each listed line, test allowed and denied requests, invalid input and forced exceptions; compare HTTP status and the visible UI message.','Для каждой указанной строки проверьте разрешённые и запрещённые запросы, неверный ввод и искусственные исключения; сравните HTTP-статус и сообщение интерфейса.']),
 rule(/provider-call|LLM provider request|payment provider request|LLM integration|payment integration/i,
 ['The code refers to an external service. A request reference does not prove that the service accepted credentials, completed a request or charged anything.','Код обращается к внешнему сервису. Наличие запроса не доказывает, что сервис принял ключ, выполнил запрос или списал средства.'],
 ['Possible failure causes include invalid credentials, unavailable model or endpoint, exhausted quota, malformed request, timeout or a provider outage; none is confirmed by the URL alone.','Возможные причины сбоя: неверный ключ, недоступная модель или адрес API, исчерпанная квота, некорректный запрос, таймаут или сбой поставщика; ни одна не подтверждается одним URL.'],
 ['If the request fails and the error is not handled, the requested generation or transaction may fail, stall or display an incorrect success state.','Если запрос завершится ошибкой без корректной обработки, генерация или транзакция может прерваться, зависнуть или показать ложное сообщение об успехе.'],
 ['In a test deployment, check a successful request and simulated 401, 429, 5xx and timeout responses. Inspect sanitized server logs, response validation and budget limits; do not expose credentials.','В тестовом развёртывании проверьте успешный запрос и имитацию ответов 401, 429, 5xx и таймаута. Изучите обезличенные серверные логи, проверку ответов и лимиты расходов; не раскрывайте ключи.']),
 rule(/html-flow|html.render|html.injection|html assignment|HTML data path|raw HTML/i,
 ['Dynamic HTML must distinguish data from executable markup; a rendering marker alone does not establish injection.','Динамический HTML должен отделять данные от исполняемой разметки; один маркер рендеринга не доказывает инъекцию.'],
 ['Untrusted values may enter HTML without context-appropriate encoding; a safe literal or sanitizer may instead be present.','Недоверенные значения могут попадать в HTML без экранирования для нужного контекста; также возможны безопасные литералы или санитайзер.'],
 ['If an untrusted value reaches the DOM as markup, page content can be altered. Script execution requires separate evidence.','Если недоверенное значение попадёт в DOM как разметка, содержимое страницы может измениться. Выполнение скриптов требует отдельного доказательства.'],
 ['Trace the value from input to rendering; test harmless markup in a local browser and verify that it remains text where intended.','Проследите значение от ввода до вывода; проверьте безвредную разметку в локальном браузере и убедитесь, что она остаётся текстом там, где это требуется.']),
 rule(/credential|environment access/i,
 ['The record concerns configuration or credential exposure, not proof of a leaked active key.','Запись касается конфигурации или возможного раскрытия ключа, а не доказывает утечку действующего ключа.'],
 ['Secrets may be stored or bundled in an inappropriate location; server-only environment access may be intentional.','Секреты могут оказаться в неподходящем хранилище или клиентской сборке; серверный доступ к переменным может быть намеренным.'],
 ['If an active secret is accessible to an unauthorized party, service access or unexpected usage may result.','Если действующий секрет доступен посторонним, возможны несанкционированный доступ или расход ресурсов.'],
 ['Inspect the server/client boundary and built public assets privately; verify active credentials without printing them.','Конфиденциально проверьте границу сервер/клиент и собранные публичные ресурсы; проверьте активность ключей, не выводя их.']),
 rule(/module.contract mismatch|relative import not found|missing-import|static entry asset not found|static-asset$/i,
 ['A required import/export or asset path was not found in the inspected source or tree.','Необходимый импорт, экспорт или путь ресурса не найден в изученном исходнике или дереве файлов.'],
 ['A stale path, renamed export, omitted file or a build-generated module may explain the mismatch.','Причиной может быть устаревший путь, переименованный экспорт, пропущенный файл или модуль, создаваемый сборкой.'],
 ['If the real resolver cannot supply the target, compilation, module linking or page loading may fail.','Если реальный механизм сборки не находит цель, компиляция, связывание модулей или загрузка страницы может завершиться ошибкой.'],
 ['Run the project build and verify the exact import/export or deployed asset URL; correct only the proven mismatch.','Выполните сборку и проверьте конкретный импорт/экспорт либо URL ресурса; исправьте только подтверждённое несоответствие.']),
 rule(/invalid (?:manifest|deployment configuration|lockfile)/i,
 ['The inspected JSON file could not be parsed as the required object.','Изученный JSON-файл не удалось разобрать как необходимый объект.'],
 ['Malformed JSON syntax or the wrong top-level JSON type.','Нарушение синтаксиса JSON или неверный тип корневого значения.'],
 ['A consumer expecting valid JSON may reject the configuration or stop the build.','Компонент, ожидающий корректный JSON, может отклонить конфигурацию или остановить сборку.'],
 ['Validate the file as JSON and against its expected schema, then rerun the project build.','Проверьте JSON и ожидаемую схему файла, затем повторите сборку.']),
 rule(/advisory|dependency inventory|lockfile|dependencies/i,
 ['Dependency metadata and advisory results cover only the identified package versions and query scope.','Метаданные зависимостей и предупреждения охватывают только выявленные версии пакетов и область запроса.'],
 ['A reported advisory may affect a resolved version; missing exact versions or unavailable lookup limits the conclusion.','Предупреждение может относиться к конкретной версии; отсутствие точных версий или недоступность сервиса ограничивает вывод.'],
 ['An affected and reachable dependency may introduce a vulnerability; a missing advisory result does not certify security.','Уязвимая и реально используемая зависимость может создать риск; отсутствие предупреждений не подтверждает безопасность.'],
 ['Compare exact installed versions with the advisory and fixed versions; run dependency and regression tests.','Сравните точные установленные версии с предупреждением и исправленными версиями; выполните проверку зависимостей и регрессионные тесты.']),
 rule(/empty.catch|optional URL fallback|fallback-status|failure status handled|error handler/i,
 ['An exception handler or fallback was detected. Its existence is not evidence that an exception occurred.','Обнаружен обработчик исключений или резервный сценарий. Его наличие не доказывает, что исключение возникло.'],
 ['The guarded operation might fail, or the catch might intentionally handle optional data.','Защищённая операция может завершиться сбоем либо catch намеренно обрабатывает необязательные данные.'],
 ['A hidden failure might leave stale/default data or prevent persistence; an intentional fallback may maintain a working interface.','Скрытый сбой может оставить устаревшие данные или помешать сохранению; намеренный резервный сценарий может сохранить работоспособность интерфейса.'],
 ['Force the guarded operation to fail in a test and inspect the fallback, status message and resulting state.','Имитируйте отказ защищённой операции в тесте и проверьте резервный сценарий, сообщение и итоговое состояние.']),
 rule(/request-timeout|external request|network|HTTP.*redirect|HTTP request failed|sample internal links|redirect/i,
 ['The observation concerns an HTTP request or response; response codes and network failure are distinct from source-code defects.','Наблюдение относится к HTTP-запросу или ответу; коды ответов и сетевой сбой отличаются от дефектов исходного кода.'],
 ['Possible causes include an incorrect route, redirect, unavailable host, network failure, timeout or intentional rejection.','Возможные причины: неверный маршрут, перенаправление, недоступный хост, сетевой сбой, таймаут или намеренный отказ.'],
 ['A failed request may block loading or a dependent action. The exact cause requires the corresponding response and logs.','Неудачный запрос может остановить загрузку или зависимое действие. Для точной причины нужны соответствующий ответ и логи.'],
 ['Repeat the exact URL request, inspect its status, redirect chain and response headers, and correlate with sanitized server logs.','Повторите запрос к указанному URL, изучите статус, цепочку перенаправлений и заголовки; сопоставьте с обезличенными логами сервера.']),
 rule(/canonical|domain identity|sitemap|robots|noindex|indexing|metadata|page title|meta description/i,
 ['This record describes a search-discovery or metadata signal, not proof of actual Google indexing.','Запись описывает сигнал поискового обнаружения или метаданные, а не доказывает фактическую индексацию Google.'],
 ['A target URL or directive may disagree with the intended canonical host, indexability or page metadata; some differences can be intentional.','Целевой URL или директива могут не соответствовать каноническому хосту, индексации или метаданным; часть отличий может быть намеренной.'],
 ['Conflicting or missing signals can complicate search discovery and canonical selection; ranking or indexing impact is not established here.','Противоречивые или отсутствующие сигналы могут затруднить обнаружение страниц и выбор канонического адреса; влияние на позиции или индексацию не установлено.'],
 ['Compare the listed URLs and directives with the intended public pages, rerun the scan and inspect the URL in Search Console.','Сравните указанные URL и директивы с нужными публичными страницами, повторите сканирование и проверьте URL в Search Console.']),
 rule(/dynamic.flow|dynamic code|wildcard cors|authorization|http-guard|rejection branch/i,
 ['The record concerns an execution or access boundary; a structural marker is not proof of a bypass.','Запись относится к границе исполнения или доступа; структурный маркер не доказывает обход защиты.'],
 ['Input may be accepted in an unintended context or permissions/control conditions may be incorrect.','Ввод может приниматься в непредусмотренном контексте либо условия доступа могут быть некорректны.'],
 ['If the boundary is ineffective, requests or data may be handled with unintended permissions or behavior.','Если граница неэффективна, запросы или данные могут обрабатываться с непредусмотренными правами или поведением.'],
 ['Test authorized and unauthorized requests and malformed input in a controlled environment; verify rejection and normal success paths.','В контролируемой среде проверьте авторизованные и неавторизованные запросы и некорректный ввод; подтвердите отказ и нормальное выполнение.']),
 rule(/performance|timing|viewport|accessibility|a11y|perf-|html size|image dimensions/i,
 ['This is a bounded page or source measurement; it does not establish real-user performance or full accessibility.','Это ограниченное измерение страницы или исходника; оно не устанавливает реальную производительность или полную доступность.'],
 ['A large response, missing attribute or render-blocking resource may contribute to the reported signal.','Большой ответ, отсутствующий атрибут или блокирующий рендеринг ресурс могут объяснять сигнал.'],
 ['If the measured condition applies to the real page, loading, layout stability or accessibility may suffer.','Если измеренное условие присутствует на реальной странице, могут пострадать скорость загрузки, стабильность макета или доступность.'],
 ['Measure the affected page in a real browser with mobile and accessibility checks; compare before and after changes.','Измерьте затронутую страницу в браузере с проверками мобильной версии и доступности; сравните до и после изменения.']),
 rule(/source-parse-rejection|source parser rejection/i,
 ['The JavaScript or JSX parser rejected this file at the stated location. The project compiler may support additional syntax.','Парсер JavaScript или JSX отклонил файл в указанном месте. Сборщик проекта может поддерживать дополнительный синтаксис.'],
 ['A syntax mistake, language extension, unsupported grammar or project transform may explain the rejection.','Причиной может быть ошибка синтаксиса, расширение языка, неподдерживаемая грамматика или преобразование сборщика.'],
 ['If the real compiler rejects the same syntax, the file will not compile. This parser alone does not establish a build failure.','Если реальный компилятор отклоняет тот же синтаксис, файл не соберётся. Один этот парсер не доказывает сбой сборки.'],
 ['Run the actual project build, inspect the compiler error at the stated source location, and repair only a reproduced error.','Запустите фактическую сборку проекта, изучите сообщение компилятора в указанном месте и исправьте только воспроизведённую ошибку.']),
 rule(/scope|coverage|unparsed|limit|history|commit|revision|test|syntax inspection|repository architecture|pinned repository|context expansion/i,
 ['This record describes what was reviewed, or what remains outside the investigation. It does not establish a defect.','Запись описывает изученную область или то, что осталось вне расследования. Она не устанавливает дефект.'],
 ['Sampling, parser support, unavailable data or a missing comparison revision can limit the evidence.','Ограничения выборки, парсера, доступности данных или отсутствие ревизии для сравнения могут ограничивать доказательства.'],
 ['A problem outside the sampled or supported scope can remain undetected.','Проблема вне изученной или поддерживаемой области может остаться необнаруженной.'],
 ['Review the excluded files or missing revision with a suitable language-specific tool and run targeted tests; do not infer a clean result.','Изучите исключённые файлы или отсутствующую ревизию подходящим инструментом для языка и выполните целевые тесты; не делайте вывода об отсутствии ошибок.'])
];
const fallback=rule(/.*/,
 ['This observation needs interpretation in the named component; the evidence does not establish an exact root cause.','Это наблюдение требует интерпретации в указанном компоненте; доказательства не устанавливают точную первопричину.'],
 ['The cause is unresolved because the submitted observation lacks sufficient causal or runtime context.','Причина не установлена: в предоставленном наблюдении недостаточно причинного контекста или данных выполнения.'],
 ['The actual effect cannot be established from this record alone. Do not assume a defect or successful operation.','Фактические последствия нельзя установить из одной этой записи. Не предполагаем ни дефект, ни успешную работу.'],
 ['Reproduce the affected behavior and collect the corresponding source, exact error/status and sanitized logs before deciding on a repair.','Воспроизведите затронутое поведение и соберите соответствующий исходник, точный статус/ошибку и обезличенные логи, прежде чем выбирать исправление.']);
const http={
 400:pair('Bad Request: the server rejects invalid request data.','400 Bad Request: сервер отклоняет некорректные данные запроса.'),
 401:pair('Unauthorized: credentials are missing or rejected.','401 Unauthorized: данные для аутентификации отсутствуют или отклонены.'),
 403:pair('Forbidden: the operation is not permitted.','403 Forbidden: операция запрещена.'),
 404:pair('Not Found: the requested route or resource is not found.','404 Not Found: запрошенный маршрут или ресурс не найден.'),
 405:pair('Method Not Allowed: the HTTP method is not accepted.','405 Method Not Allowed: HTTP-метод не поддерживается.'),
 408:pair('Request Timeout: the request did not complete in the allowed time.','408 Request Timeout: запрос не завершился за отведённое время.'),
 409:pair('Conflict: the request conflicts with current resource state.','409 Conflict: запрос конфликтует с текущим состоянием ресурса.'),
 410:pair('Gone: the resource is no longer available.','410 Gone: ресурс больше недоступен.'),
 413:pair('Payload Too Large: the request exceeds a size limit.','413 Payload Too Large: размер запроса превышает лимит.'),
 415:pair('Unsupported Media Type: the submitted content type is not accepted.','415 Unsupported Media Type: тип переданного содержимого не поддерживается.'),
 422:pair('Unprocessable Content: the server cannot process the submitted content as provided.','422 Unprocessable Content: сервер не может обработать переданные данные в таком виде.'),
 429:pair('Too Many Requests: a rate or quota limit has been reached.','429 Too Many Requests: достигнут лимит частоты запросов или квота.'),
 500:pair('Internal Server Error: the server reports an unexpected internal failure.','500 Internal Server Error: сервер сообщает о непредвиденном внутреннем сбое.'),
 502:pair('Bad Gateway: an intermediary reports an invalid upstream response.','502 Bad Gateway: промежуточный сервер получил некорректный ответ вышестоящего сервиса.'),
 503:pair('Service Unavailable: the service is temporarily unable to handle the request.','503 Service Unavailable: сервис временно не может обработать запрос.'),
 504:pair('Gateway Timeout: an intermediary did not receive an upstream response in time.','504 Gateway Timeout: промежуточный сервер не получил ответ вышестоящего сервиса вовремя.'),
 529:pair('Provider-specific error; a provider may use this status for overload. Confirm against its documentation and logs.','Нестандартный код поставщика; он может означать перегрузку. Проверьте документацию сервиса и логи.')
};
const operationText={fetch:pair('External request: connectivity, timeout or rejected upstream request.','Внешний запрос: соединение, таймаут или отказ вышестоящего сервиса.'),json:pair('JSON parsing: the response or stored data may be malformed.','Разбор JSON: ответ или сохранённые данные могут иметь неверный формат.'),storage:pair('Browser storage: access may be denied, unavailable or exceed quota.','Хранилище браузера: доступ может быть запрещён, недоступен или превышена квота.'),url:pair('URL parsing: the supplied address may be invalid.','Разбор URL: переданный адрес может быть некорректным.'),await:pair('Awaited operation: a rejected promise can transfer control to catch.','Асинхронная операция: отклонённый Promise может передать управление в catch.')};
const extra={
 noAction:pair('No automatic repair is justified. Verify the condition before changing code.','Автоматическое исправление не обосновано. Проверьте условие перед изменением кода.'),
 noLocation:pair('No exact source line was established; use the evidence above.','Точная строка исходника не установлена; используйте указанные доказательства.'),
 sourceHTTP:pair('The source defines a possible error response. This is not an observed HTTP failure.','Исходник предусматривает возможный ответ с ошибкой. Это не наблюдавшийся HTTP-сбой.'),
 httpCause:pair('The exact branch condition was not executed; this could be an intentional rejection or a handled failure.','Точное условие ветвления не выполнялось; это может быть намеренный отказ или обработанный сбой.'),
 httpImpact:pair('If this branch is reached, the caller receives a non-success status and must handle it without displaying false success.','Если эта ветка выполнится, вызывающий код получит неуспешный статус и должен обработать его, не показывая ложный успех.'),
 httpVerify:pair('Trigger this response in a test request and verify the status, safe error message, client state and intended success path.','Вызовите этот ответ тестовым запросом и проверьте статус, безопасное сообщение, состояние клиента и нормальную ветку успеха.'),
 empty:pair('The catch body is empty. Control continues without an action inside that handler; later recovery is possible.','Тело catch пустое. Управление продолжается без действия внутри обработчика; последующее восстановление возможно.'),
 nonempty:pair('The catch body contains handling statements; whether they provide appropriate recovery was not executed.','Тело catch содержит инструкции обработки; правильность восстановления при выполнении не проверялась.'),
 rethrow:pair('A throw appears inside the handler; the exception may propagate to another handler.','В обработчике присутствует throw; исключение может быть передано дальше.'),
 returns:pair('A return appears inside the handler; the operation may terminate through a fallback return.','В обработчике присутствует return; операция может завершиться резервным возвратом.'),
 notice:pair('A text-content assignment appears in the handler; whether the user sees it remains unverified.','В обработчике присутствует запись в текстовый элемент; появление сообщения у пользователя не проверено.'),
 unknownOp:pair('The operation that can raise the exception is not established by the supported source patterns.','Операция, способная вызвать исключение, не установлена поддерживаемыми шаблонами анализа.'),
 throwExplanation:pair('An explicit throw raises an exception if reached. This can be intentional validation or failure propagation, not proof of a defect.','Явный throw создаёт исключение при выполнении. Это может быть намеренная валидация или передача сбоя, а не доказательство дефекта.'),
 throwCause:pair('The condition or upstream exception triggering this throw was not executed.','Условие или предшествующее исключение, приводящее к throw, не выполнялось.'),
 throwImpact:pair('If no appropriate outer handler catches it, the operation may stop and the caller may see a failure.','Если внешний обработчик не перехватит исключение, операция может остановиться и вызывающий код увидит отказ.'),
 throwVerify:pair('Trigger both the normal and exception paths; inspect which handler receives the exception and what the user sees.','Вызовите нормальную ветку и исключение; проверьте, какой обработчик его получает и что видит пользователь.'),
 other4:pair('Client-error status: the exact semantics depend on the specific status and API contract.','Статус ошибки клиента: точный смысл зависит от кода и контракта API.'),
 other5:pair('Server-error status: the exact cause requires the service logs and API contract.','Статус ошибки сервера: для точной причины нужны логи сервиса и контракт API.')
};
const labels={};
pair('{{0}}: auth L{{1}}, catch L{{2}}','{{0}}: авторизация L{{1}}, обработчик исключений L{{2}}');
pair('{{0}}: validation L{{1}}, catch L{{2}}','{{0}}: валидация L{{1}}, обработчик исключений L{{2}}');
pair('{{0}}: auth L{{1}}, validation L{{2}}, catch L{{3}}','{{0}}: авторизация L{{1}}, валидация L{{2}}, обработчик исключений L{{3}}');
pair('Conditional consequence','Возможные последствия');
pair('The response is inside a catch handler.','Ответ формируется внутри обработчика catch.');
pair('The response is inside a conditional branch.','Ответ формируется в условной ветке.');

for(const [a,b] of [
 ['Complete diagnostic breakdown','Полная расшифровка каждой записи'],['Explanation','Расшифровка'],['Possible cause / trigger','Возможная причина / условие'],['Conditional impact','Возможные последствия'],['Severity / assessment','Критичность / статус'],['Recommended fix or next action','Исправление или следующее действие'],['How to verify','Как проверить'],['Location','Расположение'],['Observed defect','Подтверждённый дефект'],['Supported risk','Обоснованный риск'],['Unresolved signal','Неопределённый сигнал'],['Control observed','Обнаружена проверка'],['Expected behavior','Ожидаемое поведение'],['Technical context','Технический контекст'],['High / observed error','Высокая / наблюдаемая ошибка'],['Review / potential risk','Требует проверки / возможный риск'],['Undetermined','Не установлена'],['Informational / no defect established','Информационная / дефект не установлен'],['HTTP rejection or failure branch','Ветка отказа или HTTP-ошибки'],['Exception handler','Обработчик исключений'],['Source parser rejection','Парсер не смог разобрать исходник'],['Explicit exception','Явное исключение'],['An explicit HTTP error-status response is present.','Присутствует явный ответ со статусом HTTP-ошибки.'],['A catch clause handles exceptions from a try block.','Блок catch обрабатывает исключения из try.'],['A throw statement raises an exception if reached.','Оператор throw вызывает исключение при выполнении.'],['catch','обработчик исключений'],['Every retained record is explained below. A source error path is not proof that the error happened.','Ниже расшифрована каждая сохранённая запись. Наличие ветки ошибки в коде не доказывает возникновение сбоя.'],['Only selected records were sent to AI for ranking. All retained records are explained locally.','Для ранжирования в AI переданы только выбранные записи. Все сохранённые записи расшифрованы локально.']
])labels[a]=pair(a,b);
function diagnostic(f){
 const a=f.assessment||assessment(f),match=rules.find(x=>x.re.test([f.check,f.id,f.title].join(' ')))||fallback;
 const actionable=['issue','risk'].includes(a);
 let explanation=match.explanation,cause=match.cause,impact=(actionable?f.impact:'')||match.impact,verification=(actionable?f.verification:'')||match.verification;
 let action=actionable&&f.action?f.action:extra.noAction;
 const d=f.diagnostic;
 if(d?.kind==='http'&&Number.isInteger(d.status)&&d.status>=400&&d.status<=599){
  explanation=[extra.sourceHTTP,String(d.status)+' — '+(http[d.status]||(d.status<500?extra.other4:extra.other5)),d.inCatch?'The response is inside a catch handler.':'',d.conditional?'The response is inside a conditional branch.':''].filter(Boolean).join('\n');cause=extra.httpCause;impact=extra.httpImpact;verification=extra.httpVerify;action=extra.noAction;
 }else if(d?.kind==='catch'){
  explanation=[d.empty?extra.empty:extra.nonempty,d.rethrows?extra.rethrow:'',d.returns?extra.returns:'',d.notice?extra.notice:'',...(Array.isArray(d.codes)?d.codes.filter(x=>Number.isInteger(x)&&x>=400&&x<=599).map(x=>http[x]||String(x)+' — '+(x<500?extra.other4:extra.other5)):[])].filter(Boolean).join('\n');
  cause=(Array.isArray(d.operations)?d.operations.map(o=>operationText[o]).filter(Boolean):[]).join('\n')||extra.unknownOp;
  impact=rules.find(x=>x.re.test('empty catch')).impact;verification=rules.find(x=>x.re.test('empty catch')).verification;action=extra.noAction;
 }else if(d?.kind==='throw'){explanation=extra.throwExplanation;cause=extra.throwCause;impact=extra.throwImpact;verification=extra.throwVerify;action=extra.noAction;}
 if(!isRepositoryFinding(f)&&/^(redirect|links)$/.test(f.id||'')){
  const statuses=[...new Set(String(f.evidence||'').split('\n').flatMap(row=>{const m=row.match(/^(\d{3})\s+https?:|:\s*(\d{3})\s*$/);return m?[Number(m[1]||m[2])]:[];}))].filter(n=>n>=400&&n<=599);
  if(statuses.length){explanation=[explanation,...statuses.map(n=>String(n)+' — '+(http[n]||(n<500?extra.other4:extra.other5)))].join('\n');}
 }
 const locs=(Array.isArray(f.locations)?f.locations:[]).filter(x=>x&&typeof x.path==='string'&&Number.isSafeInteger(x.line)).map(x=>x.path+':'+x.line);const inferred=[...String(f.evidence||'').matchAll(/([\w./@-]+\.(?:jsx?|tsx?|mjs|cjs|py|json|html|css)):(\d+)/g)].map(m=>m[1]+':'+m[2]);
 const controlLines=/implementation control locations/i.test(f.title)?String(f.evidence||'').split('\n').flatMap(row=>{const m=row.match(/^([\w./@-]+):\s*(.+)$/);return m?[...m[2].matchAll(/\bL(\d+)\b/g)].map(x=>m[1]+':'+x[1]):[];}):[];
 const urls=!isRepositoryFinding(f)?[...String(f.evidence||'').matchAll(/https?:\/\/[^\s<>]+/g)].map(m=>m[0]):[];
 const location=[...new Set([...locs,...inferred,...controlLines,...urls])].join('\n')||extra.noLocation;
 const severity=a==='issue'||f.severity==='error'&&!isRepositoryFinding(f)?labels['High / observed error']:a==='risk'?labels['Review / potential risk']:a==='inconclusive'?labels['Undetermined']:labels['Informational / no defect established'];
 const status={issue:'Observed defect',risk:'Supported risk',inconclusive:'Unresolved signal',protected:'Control observed',expected:'Expected behavior',context:'Technical context'}[a]||'Unresolved signal';
 return {location,severity,status,explanation,cause,impact,action,verification};
}
for(const [code,meaning] of Object.entries(http))ru[code+' — '+meaning]=ru[meaning];
root.XPlainDiagnosticTranslations=Object.freeze(ru);

const focusPatterns={security:/security|credential|injection|html|cors|dynamic|environment|authorization|access|control/i,architecture:/architecture|module|configuration|syntax|package|dependenc|relationship|static entry/i,reliability:/error|catch|timeout|network|test|performance|control|payment|LLM|provider/i,seo:/canonical|redirect|robots|sitemap|search index|SEO|metadata/i};
function matchesFocus(f,focus){return Boolean(Object.hasOwn(focusPatterns,focus)&&focusPatterns[focus].test((f?.title||'')+' '+(f?.check||'')));}
function focusPriority(findings,focus){return records(findings).filter(f=>matchesFocus(f,focus)).map(f=>f.ref);}
const groupRank={issue:0,risk:1,protected:2,expected:3,context:4,inconclusive:5};
function compose(findings,{priority=[],legacy=false,mode='evidence-only',selection=null,preserveRefs=false}={}){
 const original=records(findings,{legacy,preserveRefs});
 const index=new Map(priority.map((ref,i)=>[ref,i]));
 const ordered=[...original].sort((a,b)=>groupRank[a.assessment]-groupRank[b.assessment]||(index.get(a.ref)??999)-(index.get(b.ref)??999));
 const actionable=ordered.filter(f=>['issue','risk'].includes(f.assessment));
 const controls=ordered.filter(f=>['protected','expected'].includes(f.assessment));
 const contextual=ordered.filter(f=>f.assessment==='context').sort((a,b)=>(index.get(a.ref)??999)-(index.get(b.ref)??999)||Number(!/module contract|static entry|dependency advisory|provider request|implementation control|module relationships/i.test(a.title))-Number(!/module contract|static entry|dependency advisory|provider request|implementation control|module relationships/i.test(b.title)));
 const uncertain=ordered.filter(f=>f.assessment==='inconclusive');
 const item=(text,f)=>({text,refs:f?[f.ref]:[]});
 const loc=f=>f.locations.length?' ['+f.locations.map(x=>x.path+':'+x.line).join(', ')+']':'';
 const observations=[...actionable,...controls.slice(0,2),...(!actionable.length?contextual.slice(0,3):[])].map(f=>item(`${f.title.replace(/^GitHub \/ /,'')}: ${f.evidence}${loc(f)}`,f));
 if(!observations.length)observations.push(item('No supported observation is available in the selected evidence. The investigation is inconclusive.'));
 const relevant=ordered.filter(f=>['issue','risk','inconclusive'].includes(f.assessment)||/^error-path-|provider-call/.test(f.check)||/implementation control|local module relationship|provider request|exception handler/i.test(f.title));
 const interpretable=relevant.length?relevant:ordered;
 const hypotheses=interpretable.map(f=>item(diagnostic(f).impact,f));
 const nextSteps=interpretable.map(f=>{const d=diagnostic(f);return item(d.action+'\n'+d.verification+loc(f),f);});
 if(!actionable.length)nextSteps.push(item('No source repair is justified by the selected evidence. Verify unresolved or unreviewed behavior before changing the code.'));
 const limitations=[item('Read-only source review, not a runtime, deployment or full security audit. Records are from the submitted case; their provenance is not independently authenticated by the report composer.')];
 if(legacy)limitations.push(item('Earlier GitHub evidence: previous risk classifications are not reused as current conclusions. Collect a fresh Deep investigation to use the new checks.'));
 if(uncertain.length)limitations.push(item(`${uncertain.length} unresolved record(s) in the selected set; not promoted to defects.`));
 for(const f of original.filter(f=>/coverage and limitations|dependency advisory lookup unavailable|unsupported or unparsed source|evidence retention limit|parent revision comparison/i.test(f.title)).slice(0,5))limitations.push(item(f.evidence,f));
 
 if(selection&&selection.included<selection.total)limitations.push(item('Only selected records were sent to AI for ranking. All retained records are explained locally.'));
 if(mode==='evidence-fallback')limitations.push(item('The AI ranking response was invalid. A deterministic report was returned instead; the original attempt may still count against the shared budget.'));
 const sections=[{title:'OBSERVATIONS',items:observations},{title:'CONDITIONAL CONSEQUENCES',items:hypotheses},{title:'RESOLUTION & VERIFICATION',items:nextSteps},{title:'LIMITATIONS',items:limitations}];
 const header=mode==='ai-ranked'?'AI-prioritized evidence report — statements reproduced from submitted evidence.':mode==='evidence-fallback'?'Evidence-only fallback — AI ranking was not accepted.':'Evidence-only report — no model generation.';
 const diagnostics=ordered.map(f=>({ref:f.ref,title:f.title.replace(/^GitHub \/ /,''),evidence:f.evidence,...diagnostic(f)}));
 const answer=[header,...sections.map(s=>s.title+'\n'+(s.items.map(i=>'• '+i.text+(i.refs.length?' ['+i.refs.join(', ')+']':'')).join('\n')||'None established.')),'COMPLETE DIAGNOSTIC BREAKDOWN\n'+diagnostics.map(d=>[d.ref+' — '+d.title,'Location: '+d.location,'Severity / assessment: '+d.severity+' / '+d.status,'Evidence: '+d.evidence,'Explanation: '+d.explanation,'Possible cause / trigger: '+d.cause,'Conditional impact: '+d.impact,'Recommended fix or next action: '+d.action,'How to verify: '+d.verification].join('\n')).join('\n\n'),'EVIDENCE KEY\n'+original.map(f=>f.ref+' — '+f.title).join('\n')].join('\n\n');
 return {answer,sections,diagnostics,reportMode:mode,...(selection?{selection}:{})};
}
function validateRanking(raw,findings){
 const fenced=String(raw).trim().match(/^```(?:json)?\s*\n?([\s\S]*?)\n?\x60``$/i);
 const obj=JSON.parse(fenced?fenced[1]:raw);
 const allowed=new Set(findings.map(f=>f.ref));
 if(!obj||typeof obj!=='object'||Array.isArray(obj)||Object.keys(obj).length!==1||!Array.isArray(obj.priority)||obj.priority.length===0||obj.priority.length>12||new Set(obj.priority).size!==obj.priority.length||obj.priority.some(ref=>typeof ref!=='string'||!allowed.has(ref)))throw Error('Invalid evidence ranking');
 return obj.priority;
}
root.XPlainEvidenceReport=Object.freeze({records,assessment,isRepositoryFinding,isRepositoryCase,matchesFocus,focusPriority,compose,diagnostic,validateRanking});
})(globalThis);
