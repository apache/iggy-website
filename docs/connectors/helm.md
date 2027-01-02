# Helm chart

> Install Apache Iggy Connectors on Kubernetes, supply connector files and credentials, and keep source checkpoints across upgrades.

Rendered page: https://iggy.apache.org/docs/connectors/helm/

Source: https://github.com/apache/iggy-connectors/blob/master/docs/helm.mdx

Docs version: the upcoming Apache Iggy release, from the master branches of apache/iggy and apache/iggy-connectors

The `iggy-connectors` chart runs one connectors runtime on Kubernetes. It connects to an existing [Iggy server](https://iggy.apache.org/docs/server/helm.md). The default `apache/iggy-connect` image includes the source and sink plugins.

## Get the chart and its examples

**Before the first stable release, use an [Apache Iggy Connectors checkout](https://github.com/apache/iggy-connectors).** The Helm repository and Artifact Hub list the chart only after publication. Run the examples from the root of the checkout.

**For a published release**, run this command in an empty directory to get the latest stable chart and its examples.

```bash
helm pull iggy-connectors --repo https://downloads.apache.org/iggy/helm-chart --untar --untardir helm/charts
```

To select a release, add `--version X.Y.Z` with its exact chart version. Both paths give you `helm/charts/iggy-connectors`. Run the remaining commands from the same directory.

Use Kubernetes 1.19 or newer. Point Helm and `kubectl` at the same cluster and namespace. Choose one example per namespace because both use the same Helm release name.

## Run the Random source and Stdout sink

Use a disposable namespace with a compatible [single server](https://iggy.apache.org/docs/server/helm/#run-a-single-server) named `iggy`. The example expects a Service named `iggy` on TCP port 8090 and the default credentials in the `iggy-root-credentials` Secret.

Use the images selected by the charts for compatible releases. If an older server chart still selects `0.10.0`, its protocol predates this runtime. For a disposable development server, add `--set-string server.image.tag=edge` to the server install command or pin a compatible build from [Docker Hub](https://hub.docker.com/r/apache/iggy/tags).

Create a stream with the CLI in the server Pod.

```bash
kubectl exec deployment/iggy -- iggy -u iggy -p changeit stream create example_stream
```

Create a persisted topic with one partition.

```bash
kubectl exec deployment/iggy -- iggy -u iggy -p changeit topic create example_stream example_topic 1 none 1d --durability persisted
```

Install the chart with the two connector configurations in `random-stdout.yaml`. The example sets `state.ephemeral: true`, so replacing the Pod discards the Random source checkpoint.

```bash
helm install iggy-connectors ./helm/charts/iggy-connectors -f helm/charts/iggy-connectors/examples/random-stdout.yaml --wait
```

Read the connector logs.

```bash
kubectl logs statefulset/iggy-connectors
```

The [Random source](https://iggy.apache.org/docs/connectors/sources/random.md) adds `test_field` to each message and sends it to `example_stream/example_topic`. The [Stdout sink](https://iggy.apache.org/docs/connectors/sinks/stdout.md) adds `message` before it prints the payload. Look for both fields in the same payload. This shows that the sink received a message from the source.

## Supply your own configuration

Set `iggy.address` to the TCP address that the Pod can reach. The default is `iggy:8090`. Use a dedicated Iggy account with permission to access the streams and topics that your plugins use.

Set `iggy.existingSecret.name` to the name of a Kubernetes Secret in the runtime namespace. The chart reads the `username` and `password` keys by default. To use different keys, set `iggy.existingSecret.usernameKey` and `iggy.existingSecret.passwordKey`. For a personal access token, set `iggy.existingSecret.tokenKey` to the key that holds the token. The runtime then uses only the token.

Choose one way to supply connector files.

| Value | When to use it |
| --- | --- |
| `connectors.files` | Use a map of filenames to TOML text for non-sensitive data. The ConfigMap and the Helm release both contain this text. |
| `connectors.existingSecret` | Use the name of a Secret that contains one TOML file per key. A key named `stdout.toml` becomes `/connectors/stdout.toml`. |

Use filenames that end in `.toml`. The runtime skips hidden files and `Cargo.toml`. Give each connector a distinct combination of type, key and version. For a bundled plugin, specify its library name, for example `path = "libiggy_connector_stdout_sink"`. See [runtime configuration](https://iggy.apache.org/docs/connectors/runtime.md) for plugin configuration and environment variables.

The runtime reads the files at startup. The chart mounts them as read-only. Edit the values file or the external Secret to change a connector. To mount TLS CA certificates or file-based plugin credentials, use `extraVolumes` and `extraVolumeMounts`. For cloud workload identity, configure `serviceAccount`.

The StatefulSet uses a headless Service for Pod identity. The Service exposes no ports. The management API and optional metrics endpoint listen on loopback inside the Pod. To enable metrics, set `IGGY_CONNECTORS_HTTP_METRICS_ENABLED` to `"true"` in `env`.

Each loaded plugin library has its own Tokio runtime. Set `TOKIO_WORKER_THREADS` in `env` to choose the number of worker threads per runtime, especially when the Pod can use all CPUs on the node.

Use `podSecurityContext` and `securityContext` to adjust Pod and container permissions. If your cluster assigns IDs, set `runAsUser`, `runAsGroup` and `fsGroup` under `podSecurityContext` to `null`. Helm then omits the chart's default IDs.

## Keep source checkpoints

A checkpoint records the progress of a source. **Choose where to store checkpoints before installing.** For file storage, set `state.existingClaim` to a dedicated persistent volume claim or explicitly choose temporary storage with `state.ephemeral: true`. The runtime needs write access to `/app/local_state`.

When a source supplies a checkpoint, the runtime waits for the save before acknowledging the batch. Prefer a low-latency filesystem on block storage. The example claim uses `ReadWriteOnce`, which allows multiple Pods on the same node. On Kubernetes 1.29 or newer with a compatible CSI driver, use `ReadWriteOncePod` to limit the claim to one Pod.

**Keep one runtime per checkpoint directory.** Two copies of a source can produce duplicates and overwrite each other's state. If a node becomes unreachable, do not force-delete its Pod until you have confirmed the old runtime cannot resume.

For [HTTP state storage](https://iggy.apache.org/docs/connectors/runtime/#state-storage), set `IGGY_CONNECTORS_STATE_STORAGE` to `http` and `IGGY_CONNECTORS_STATE_HTTP_URL` to the state server's base URL in `env`. Leave `state.existingClaim` empty and `state.ephemeral` false.

### Install with a persistent claim

For a fresh installation, prepare two Secrets in the runtime namespace. Put your Iggy token in the `token` key of `iggy-credentials`. Put your connector files in `connector-files`. Keep credentials out of the Helm values file and command arguments.

If your cluster has a default storage class, create the 1 GiB claim named `connector-state`.

```bash
kubectl apply -f helm/charts/iggy-connectors/examples/state.yaml
```

The file `helm/charts/iggy-connectors/examples/existing-secrets.yaml` refers to these two Secrets and the claim. Adjust the names and broker address to match your installation.

```bash
helm install iggy-connectors ./helm/charts/iggy-connectors -f helm/charts/iggy-connectors/examples/existing-secrets.yaml --wait
```

## Upgrade or remove the runtime

The chart uses a StatefulSet with one replica. During a normal update, Kubernetes waits for the old Pod to terminate before starting its replacement. Allow for downtime. The Pod uses `terminationGracePeriodSeconds` (120 seconds by default) to drain connectors before Kubernetes sends SIGKILL. See [Shutdown](https://iggy.apache.org/docs/connectors/runtime/#shutdown) on the runtime page to size it for your sources and sinks. If you installed an earlier development chart that used a Deployment, scale that Deployment to zero and wait for its Pod to terminate before upgrading.

Keep the same claim and connector keys on upgrade. Changing either can start a source without its previous checkpoint. [Get the target chart](https://iggy.apache.org/docs/connectors/helm/#get-the-chart-and-its-examples) in a separate directory and use your original values file. This example upgrades the release that uses external Secrets.

```bash
helm upgrade iggy-connectors ./helm/charts/iggy-connectors -f helm/charts/iggy-connectors/examples/existing-secrets.yaml --wait
```

A change to `connectors.files` replaces the Pod on upgrade. If you change a Secret without changing its name, run `kubectl rollout restart statefulset/iggy-connectors`.

The startup probe checks `/health` every 5 seconds and allows 30 failures. If your plugins need longer to start, increase `startupProbe.failureThreshold` or `startupProbe.periodSeconds`. Set `startupProbe.timeoutSeconds` to change the timeout for each check.

If the new Pod never becomes Ready, the rollout stalls. Revert the faulty configuration first, then delete the unready Pod so the StatefulSet can recreate it with the corrected configuration.

The readiness probe calls `/health`. A ready Pod can still have a plugin in the `Error` state. Read the logs for restored source state and new deliveries. If a connector fails, inspect the TOML, library name, broker address, permissions and topic. See [state storage](https://iggy.apache.org/docs/connectors/runtime/#state-storage) for recovery behavior.

Remove the release with `helm uninstall iggy-connectors`. The external claim, external Secrets, Iggy stream and topic remain. Delete them separately only when you no longer need their data.
