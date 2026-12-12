import { context, propagation, ROOT_CONTEXT, SpanStatusCode, trace } from '@opentelemetry/api';
import { TracerProvider, SimpleSpanProcessor } from '@opentelemetry/sdk-trace';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { W3CTraceContextPropagator } from '@opentelemetry/core';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';

export function iniciar(servico, exporter = new OTLPTraceExporter({url: process.env.OTLP_URL})) {
  const provider = new TracerProvider({
    resource: resourceFromAttributes({'service.name': servico}),
    spanProcessors: [new SimpleSpanProcessor({exporter})]
  });
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  propagation.setGlobalPropagator(new W3CTraceContextPropagator());
  trace.setGlobalTracerProvider(provider);
  return provider;
}

export function propagar() {
  const cabecalho = {};
  propagation.inject(context.active(), cabecalho);
  return cabecalho;
}

export function restaurar(cabecalho) {
  return propagation.extract(ROOT_CONTEXT, cabecalho);
}

export function medir(nome, atributos, tarefa, pai = context.active()) {
  const tracer = trace.getTracer('portfolio-integracoes');
  return tracer.startActiveSpan(nome, {attributes: atributos}, pai, async span => {
    try {
      return await tarefa(span);
    } catch (erro) {
      span.setStatus({code: SpanStatusCode.ERROR, message: erro.message});
      throw erro;
    } finally {
      span.end();
    }
  });
}

export function registrar(evento, id) {
  const ativo = trace.getActiveSpan()?.spanContext();
  console.log(JSON.stringify({evento, pedido: id, trace_id: ativo?.traceId, span_id: ativo?.spanId}));
}
