---
hide:
  - toc
description: Двусторонний обмен между 1С и Apache Kafka. Установка расширения, примеры правил и диагностика очередей.
---

<div class="portal-hero" markdown="1">

<div class="portal-hero-copy" markdown="1">

# Обмен между 1С и Apache Kafka { #kafka-adapter }

Передавайте данные о товарах в интернет-магазин и принимайте заказы в 1С. Подсистема отправляет и получает сообщения в фоне, ведёт очереди и показывает, где остановился обмен.

<div class="portal-actions" markdown="1">

[Отправить первое сообщение](start/index.md){ .portal-button }
[Скачать адаптер :material-download-outline:](https://github.com/ShadobaAI/kafka-adapter/releases){ .portal-button .portal-secondary }

</div>

[Требования](user/installation/requirements.md) · 1С 8.3.26+ · БСП 3.1.10+ · [MPL 2.0](overview/about.md#source-and-license)

</div>

<div class="portal-demo" markdown="1">

=== "Панель 1С"

    <!-- demo:admin -->

=== "Подключение"

    <!-- demo:broker -->

=== "Задания"

    <!-- demo:admin-jobs -->

</div>

</div>

## С чего начать { #tasks }

<div class="portal-routes" markdown="1">

<div markdown="1">

### [Оценить внедрение](overview/index.md) { #evaluate }

Что готово в адаптере, какие работы останутся вашей команде и как проверить результат пилота.

</div>
<div markdown="1">

### [Спроектировать обмен](overview/contract.md) { #plan }

Выберите направление, согласуйте ключи и решите, как обрабатывать повторы и удаления.

</div>
<div markdown="1">

### [Установить адаптер](user/installation/index.md) { #install }

Подключите расширение или встройте подсистему. Для действующей базы есть [порядок обновления](user/installation/updating.md).

</div>
<div markdown="1">

### [Написать правило](user/development/index.md) { #integrate }

Подберите [метод API](user/development/api.md) и проверьте отправку или загрузку на [готовых примерах](user/examples/index.md).

</div>
<div markdown="1">

### [Восстановить обмен](user/operations/index.md) { #troubleshoot }

Найдите причину по [статусу](user/operations/statuses.md) или [тексту ошибки](user/operations/troubleshooting.md) и оцените риск дублей перед повтором.

</div>
<div markdown="1">

### [Изменить адаптер](project/index.md) { #develop }

Найдите ответственный модуль, подготовьте стенд и выберите проверки перед выпуском.

</div>

</div>

<div class="portal-quick" id="quick-links" markdown="1">

[Брокеры](user/configuration/brokers.md) [Продюсеры](user/configuration/producers.md) [Консьюмеры](user/configuration/consumers.md) [Вопросы и ответы](faq/index.md) [Глоссарий](glossary.md)

</div>
