# Casa Inteligente

Painel Next.js para consultar o estado e ligar ou desligar dispositivos Tuya pela rede local. O servidor usa a biblioteca [TuyAPI](https://github.com/codetheweb/tuyapi) e precisa conseguir acessar o IP dos aparelhos pela porta TCP 6668.

## Rodar o painel

```bash
npm ci
cp .env.example .env.local
npm run dev -- --hostname 127.0.0.1 --port 3001
```

Abra [http://localhost:3001](http://localhost:3001). Com a lista vazia, a tela mostra os passos de configuração. Para acessar de outro aparelho na rede de casa, inicie o servidor com `--hostname 0.0.0.0` e abra `http://IP-DO-SERVIDOR:3001`. O painel pressupõe uma rede confiável, pois qualquer pessoa com acesso ao servidor pode enviar comandos.

## Adicionar um dispositivo

Use um aparelho já pareado e compatível com o protocolo local. Edite `TUYA_DEVICES` no `.env.local` com um objeto por aparelho e reinicie o servidor.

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

O [.env.example](.env.example) contém apenas valores fictícios. Guarde as chaves reais no `.env.local`, que está no `.gitignore`. O servidor lê `TUYA_DEVICES` e manda ao navegador somente o ID, o nome e o estado dos dispositivos. Se uma chave contiver `$`, escreva `\$` no `.env.local` para evitar a expansão de variáveis pelo Next.js. Para obter a chave e identificar a versão do protocolo, consulte o [guia de configuração da TuyAPI](https://github.com/codetheweb/tuyapi/blob/master/docs/SETUP.md).
