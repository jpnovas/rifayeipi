# Manual de uso — RifaBlindada Club (Guía didáctica)

Bienvenido/a. Esta guía explica **cómo usar el sistema paso a paso**, en lenguaje simple, para gestionar una rifa (boletas, vendedores, cobros, cobertura de premios y sorteo), con recordatorios, exportaciones y respaldos.

---

## 1) ¿Qué es este sistema?

Es una aplicación web para **organizar una rifa** de forma ordenada:

- Registrar **boletas** (números), **compradores** y **vendedores**.
- Controlar **pagos** (contado o cuotas).
- Calcular automáticamente la **cobertura** (cuánto hay que jugar en la quiniela/oficina según premios).
- Preparar el **Día del sorteo** (planilla, Bono Contado en dos etapas, exportes).
- Ver un **Panel** con números clave, alertas y el **próximo sorteo** (si configurás sorteos programados).

Funciona en **computadora y teléfono** (navegador). Si está conectada a **Firebase/Internet con la configuración correcta**, **todos ven los mismos datos** (mismo club). Si no, los datos pueden guardarse solo en ese dispositivo/navegador (modo local).

---

## 2) Cómo abrir la app

- **En línea (Vercel / GitHub Pages)**: abrís la dirección que te compartieron (ej. la URL de Vercel o `https://usuario.github.io/rifayeipi/` según tu caso).
- **En tu computadora (prueba)**: si alguien la levanta con `npm run dev`, se abre una dirección local (ej. `http://localhost:5173`).

Recomendaciones:
- Usá **Chrome, Edge o Firefox** actualizados.
- En celular, podés “Agregar a pantalla de inicio” para usarla como app.

---

## 3) Pantallas del menú (módulos)

En el costado o menú principal verás secciones. Las más usadas:

| Sección | Para qué sirve |
|--------|----------------|
| **Panel** | Resumen general: dinero recaudado, estado de boletas, alertas, recordatorios, próximo sorteo. |
| **Boletas** | Ver el listado de números, asignar a vendedor/comprador, registrar pagos, cargar datos del Bono Contado (si aplica), marcar estados. |
| **Vendedores** | Alta de vendedores, comisiones, rangos de boletas asignadas (si lo usás), seguimiento de lo cobrado. |
| **Día del sorteo** | Elegir **periodo/sorteo** (mensual o final si están configurados), ver cobertura, exportar planillas (PDF/Excel), resolver **Bono Contado** (Vespertina/Nocturna). |
| **Configuración** | Datos del club, precios, cuotas, fechas, **sorteos programados**, premios, Bono Contado, premio cumplidor, exportar respaldo y brief para folleto. |

---

## 4) Orden recomendado de trabajo (paso a paso)

### Paso 1 — Configurar la rifa (una vez o cuando cambien datos)

1. Entrá a **Configuración**.
2. Completá **Identidad**: nombre del club, título de la rifa, estado.
3. Revisá **Estructura del talonario**: cantidad de cifras, números por boleta, cantidad total de boletas, semilla (solo si sabés lo que hacés).
4. En **Finanzas y calendario**: precio, cuotas, valor de cuota, fecha límite **Bono Contado**, fecha del sorteo principal (o usá **Sorteos programados**).
5. Si usás sorteos por mes: sección **“Sorteos programados (mensuales y final)”**. Agregá cada sorteo con:
   - etiqueta (ej. “Sorteo Mensual 1”),
   - tipo (Mensual o Final),
   - fecha,
   - premio/descripción y montos que correspondan.
6. Ajustá **Tabla de premios** (valores, ubicaciones, multiplicadores) según tu realidad. El sistema calcula apuestas sugeridas.
7. Si ofrecen **Bono Contado**: activalo y completá datos (premio, montos, multiplicadores). Guardá cambios.
8. Opcional: **Premio cumplidor puntual**.
9. Pulsá **Guardar cambios**. Si el sistema avisa de cambios estructurales, leé el mensaje antes de confirmar.

**Tip:** antes de cambios grandes, usá **Exportar respaldo JSON** en Configuración.

---

### Paso 2 — Cargar vendedores (si corresponde)

1. Entrá a **Vendedores**.
2. Agregá nombre, teléfono y comisión si la usan.
3. Asigná rangos de boletas si el flujo de tu club lo usa (según cómo esté configurado el sistema).

---

### Paso 3 — Trabajar boletas (ventas y cobros)

1. Entrá a **Boletas**.
2. Buscá la boleta por número o filtrá por estado.
3. Al abrir/editar una boleta podés:
   - asignar **vendedor**,
   - cargar **comprador** (nombre, teléfono, etc., según campos disponibles),
   - elegir plan **contado** o **cuotas**,
   - registrar **pagos** (monto, fecha, método).
4. Si la boleta es elegible para **Bono Contado** y ya pagó en plazo, cargá los números del bono cuando el sistema lo pida (etapa 1 / etapa 2 según tu flujo).

Estados habituales (referencia): **Disponible**, **Reservada**, **En curso/cuotas**, **Pagada**, etc., según lo que muestre la app en tu versión.

---

### Paso 4 — Panel: seguimiento diario

En **Panel** revisá:
- recaudado, boletas por estado,
- **alertas** (cuotas vencidas, bonos sin cargar, etc.),
- **recordatorio Quiniela Nacional** (Vespertina 18:00, Nocturna 21:00, lunes a sábado): es un recordatorio visual, **no** carga resultados automáticamente.
- **Próximo sorteo** (si configuraste sorteos programados): fecha, descripción y costo estimado del periodo.

---

### Paso 5 — Día del sorteo

1. Entrá a **Día del sorteo**.
2. Si hay **sorteos programados**, elegí el periodo (Mensual 1, 2, 3 o Final, etc.).
3. Revisá los totales/cobertura del periodo.
4. Exportá **PDF** o **Excel** para llevar a la agencia/quiniela (según necesites).
5. Si usás **Bono Contado**:
   - pestaña/sección **Bono Contado**: cargá el número ganador de **Vespertina** cuando corresponda, revisá aciertos y la reinversión para **Nocturna**.
6. Seguín el **protocolo del día** que muestra la pantalla (horarios orientativos según recordatorio).

Importante: los números y montos son la **planilla que armó el sistema**; verificá siempre antes de jugar en la agencia.

---

## 5) Sorteos programados (mensuales)

Si definiste varios periodos en Configuración:

- Cada periodo tiene su **fecha** y su **regla de cobertura** (según lo que cargaste: apuesta por número, números cubiertos, etc.).
- En **Día del sorteo** el selector cambia el contexto (qué sorteo estás preparando).
- En **Panel** aparece el **próximo sorteo** más cercano.

La elegibilidad mensual usa una regla simple en el sistema: se considera según **pagos registrados** (cuotas/pagos cargados). Si tu club usa otra política, ajustá la carga de pagos para que coincida.

---

## 6) Bono Contado (resumen práctico)

- Es un beneficio para **pagos de contado dentro del plazo** (según config).
- Suele ser en **dos etapas**: Vespertina (números cortos) y Nocturna (reinversión). El sistema ayuda a agrupar y calcular montos.
- Debés cargar números en las boletas elegibles antes del sorteo correspondiente.

Si no lo usan, pueden dejarlo desactivado en Configuración.

---

## 7) Exportaciones y reportes

En distintas pantallas (según versión) podés:
- **Exportar Excel/PDF** de cobertura (Día del sorteo).
- En **Configuración**: **descargar respaldo JSON** (muy importante), e **imprimir/exportar brief para folleto** (texto/Markdown/PDF según botones disponibles) para armar publicidad con ayuda de IA si quieren.

**Recomendación:** exporten un **respaldo JSON** antes de cambios grandes o fin de semana de sorteo.

---

## 8) Respaldo y datos

- **Respaldo JSON**: en Configuración → “Exportar respaldo JSON”. Guardalo en una carpeta segura (nube, USB).
- **Importar respaldo**: solo si sabés que es el archivo correcto (puede reemplazar datos). Usalo con cuidado.
- **Datos de prueba**: existe la opción de cargar demo para probar; eso puede **borrar/reemplazar** datos actuales según el aviso en pantalla. No lo uses en producción sin respaldo.

---

## 9) Base de datos y acceso desde varios dispositivos

- Con **Firebase/Firestore bien configurado** (mismo proyecto y mismas variables en el deploy), **PC y celular ven los mismos datos**. Ideal para que el club trabaje desde varios lugares.
- Sin Firebase o en modo local, los datos pueden quedar **solo en ese navegador/dispositivo**.
- **Un mismo club**: alcanza con **una sola** base/configuración compartida.
- **Clubes distintos**: necesitarían separación (otro proyecto o sistema por club); no es lo mismo que “compartir” la misma rifa.

---

## 10) Preguntas frecuentes rápidas

**¿Puedo editar un premio o un precio después?**  
Sí, en Configuración. Cambios estructurales (cantidad de boletas, cifras, etc.) pueden regenerar inventario: el sistema avisa.

**¿El sistema trae resultados de la Quiniela automáticamente?**  
No. Muestra recordatorios; los resultados los cargás vos (ej. número ganador del Bono Contado).

**¿Qué hago si algo sale mal?**  
Exportá respaldo JSON, anotá qué hiciste y revisá mensajes en pantalla. Si el problema es técnico, guardá capturas y el archivo de respaldo para soporte.

---

## 11) Glosario corto

- **Boleta/ticket**: número (o números) vendido(s) al comprador.
- **Cobertura**: dinero/jugadas preparadas en la agencia según premios y números vendidos/elegibles.
- **Periodo/sorteo programado**: cada sorteo mensual o el final, con fecha y reglas propias.
- **Bono Contado**: beneficio para pagos anticipados, con etapas (Vespertina/Nocturna) según config.

---

*Manual generado para RifaBlindada Club. Si tu pantalla tiene opciones con nombres ligeramente distintos, la lógica es la misma: Configurar → Vendedores → Boletas → Panel/Día del sorteo.*