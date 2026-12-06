# Casa Inteligente

Painel Next.js para consultar o estado e ligar ou desligar aparelhos pela Tuya Cloud. O servidor precisa de acesso à internet. Os aparelhos podem estar em redes diferentes e precisam estar online na Tuya.

## Rodar o painel

```bash
npm ci
test -f .env.local || cp .env.example .env.local
npm run dev -- --hostname 127.0.0.1 --port 3001
```

Abra [http://localhost:3001](http://localhost:3001). Com a lista vazia, a tela mostra os passos de configuração. Para acessar de outro aparelho na rede de casa, inicie o servidor com `--hostname 0.0.0.0` e abra `http://IP-DO-SERVIDOR:3001`. O painel pressupõe uma rede confiável, pois qualquer pessoa com acesso ao servidor pode enviar comandos.

## Importar aparelhos de um projeto Tuya

1. Na [Tuya Developer Platform](https://platform.tuya.com/), abra o projeto **Smart Home**. Em **Devices**, confira se a conta Tuya Smart ou Smart Life já está vinculada e se os aparelhos aparecem em **All Devices**. O projeto precisa ter acesso ao serviço **IoT Core**.
2. Em **Overview → Authorization Key**, copie o **Client ID** e o **Client Secret** para `TUYA_CLIENT_ID` e `TUYA_CLIENT_SECRET` no `.env.local`. Defina `TUYA_REGION` de acordo com o **data center do projeto**.
3. Reinicie o servidor e abra o painel. Use **Atualizar** para reler a lista, a disponibilidade e o estado dos aparelhos.

| `TUYA_REGION` | Data center |
| --- | --- |
| `us` | Western America |
| `us-east` | Eastern America |
| `eu` | Central Europe |
| `eu-west` | Western Europe |
| `cn` | China |
| `in` | India |
| `sg` | Singapore |

O servidor consulta as funções de cada aparelho e habilita o interruptor quando encontra uma instrução booleana de liga/desliga. Se houver várias saídas, usa a instrução principal ou a primeira saída. Depois de enviar o comando à Tuya, o painel consulta o estado reportado pelo aparelho para confirmar a mudança. Aparelhos offline ou sem controle compatível continuam na lista com o motivo da indisponibilidade.

A lista importada fica na memória do servidor e é recarregada após um reinício. Se a Tuya Cloud estiver indisponível, o painel pode mostrar a última lista consultada durante a execução atual do servidor. Os comandos dos aparelhos importados continuam dependendo da disponibilidade da API.

O navegador precisa alcançar o endereço do painel. A comunicação com os aparelhos sai do servidor para a Tuya Cloud. [Vincular a conta](https://developer.tuya.com/en/docs/developer/apply-cloud-api-key?id=Kff30z8sv62ah) · [API de comandos](https://developer.tuya.com/en/docs/cloud/e2512fb901?id=Kag2yag3tiqn5)

## Cadastro manual

Use `TUYA_DEVICES` no `.env.local` para cadastrar aparelhos fora do projeto compatíveis com o protocolo local. O servidor usa a [TuyAPI](https://github.com/codetheweb/tuyapi) e precisa alcançar esses IPs pela porta TCP 6668. Se o ID também aparecer no projeto, o painel usa o controle pela Tuya Cloud. Reinicie o servidor depois de editar.

| Campo | Valor |
| --- | --- |
| `id` | ID do dispositivo informado pela Tuya |
| `name` | Nome que aparece no painel |
| `ip` | IPv4 local do dispositivo |
| `key` | Chave local de 16 caracteres do dispositivo |
| `version` | Versão do protocolo local, de `"3.1"` a `"3.5"` |
| `dps` | Número do datapoint booleano de liga/desliga. O padrão é `1`. |

```dotenv
TUYA_DEVICES='[{"id":"id-do-dispositivo","name":"Tomada da sala","ip":"192.168.1.100","key":"chave-local-aqui","version":"3.3","dps":1}]'
```

O [.env.example](.env.example) contém apenas valores fictícios. Guarde as chaves reais no `.env.local`, que está no `.gitignore`. O servidor mantém as credenciais, IPs e chaves locais fora das respostas ao navegador. Se uma chave contiver `$`, escreva `\$` no `.env.local` para evitar a expansão de variáveis pelo Next.js. Para obter manualmente a chave e a versão do protocolo, consulte o [guia de configuração da TuyAPI](https://github.com/codetheweb/tuyapi/blob/master/docs/SETUP.md).
