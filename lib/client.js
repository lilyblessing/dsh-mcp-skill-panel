window.__ModuleLoader__.load({
	id: "dsh-mcp-skill-panel",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		//#region \0rolldown/runtime.js
		var __create = Object.create;
		var __defProp = Object.defineProperty;
		var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
		var __getOwnPropNames = Object.getOwnPropertyNames;
		var __getProtoOf = Object.getPrototypeOf;
		var __hasOwnProp = Object.prototype.hasOwnProperty;
		var __copyProps = (to, from, except, desc) => {
			if (from && typeof from === "object" || typeof from === "function") for (var keys = __getOwnPropNames(from), i = 0, n = keys.length, key; i < n; i++) {
				key = keys[i];
				if (!__hasOwnProp.call(to, key) && key !== except) __defProp(to, key, {
					get: ((k) => from[k]).bind(null, key),
					enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
				});
			}
			return to;
		};
		var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", {
			value: mod,
			enumerable: true
		}) : target, mod));
		//#endregion
		let react = require("react");
		react = __toESM(react, 1);
		let react_jsx_runtime = require("react/jsx-runtime");
		//#region src/client/add-mcp.tsx
		/**
		* 添加 MCP 弹窗（快速迁移）：粘贴其它 harness 的 mcpServers JSON，
		* 在弹窗内选择「全局 / 项目」目标，转换预览后确认添加。
		*
		* - 全局：写入 <profile>/cordis.patch.yml（- insert: 块，${VAR} → !!js 表达式）+ 立即挂载
		* - 项目：写入 <workspace>/.dsh/mcps/mcp.json（与子目录扫描去重规则一致）+ 重扫挂载
		* 全部逻辑（token / 预览 / 添加 / 结果展示）都在本组件内部，对 views.tsx 零侵入。
		* 样式走宿主 --dsw-alias-* 主题变量（与 views.tsx 一致），本地私有 C，不导出。
		*/
		const C$2 = {
			overlay: {
				position: "fixed",
				inset: 0,
				background: "rgba(0, 0, 0, 0.45)",
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				zIndex: 1e3
			},
			modal: {
				width: "min(680px, calc(100vw - 48px))",
				maxHeight: "calc(100vh - 80px)",
				overflowY: "auto",
				background: "var(--dsw-alias-bg-layer-1)",
				border: "1px solid var(--dsw-alias-border-l2)",
				borderRadius: 10,
				padding: "16px 18px",
				display: "flex",
				flexDirection: "column",
				gap: 12,
				boxShadow: "0 8px 30px rgba(0,0,0,0.25)"
			},
			title: {
				margin: 0,
				fontSize: 16,
				fontWeight: 600,
				color: "var(--dsw-alias-label-primary)"
			},
			textarea: {
				font: "inherit",
				fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace",
				fontSize: 12,
				lineHeight: "18px",
				background: "var(--dsw-alias-bg-layer-2)",
				color: "var(--dsw-alias-label-primary)",
				border: "1px solid var(--dsw-alias-border-l2)",
				borderRadius: 6,
				padding: "8px 10px",
				resize: "vertical",
				minHeight: 120
			},
			row: {
				display: "flex",
				alignItems: "center",
				gap: 8
			},
			label: {
				fontSize: 12,
				color: "var(--dsw-alias-label-secondary)"
			},
			tab: (active) => ({
				font: "inherit",
				cursor: "pointer",
				border: "1px solid",
				borderRadius: 6,
				padding: "4px 14px",
				fontSize: 12,
				fontWeight: active ? 600 : 400,
				color: active ? "var(--dsw-alias-label-primary)" : "var(--dsw-alias-label-tertiary)",
				background: active ? "color-mix(in srgb, var(--dsw-alias-state-info-primary, #4a90d9) 16%, transparent)" : "transparent",
				borderColor: active ? "var(--dsw-alias-state-info-primary, #4a90d9)" : "var(--dsw-alias-border-l2)"
			}),
			hint: {
				margin: 0,
				fontSize: 11,
				color: "var(--dsw-alias-label-tertiary)",
				overflow: "hidden",
				textOverflow: "ellipsis",
				whiteSpace: "nowrap"
			},
			action: {
				font: "inherit",
				cursor: "pointer",
				border: "1px solid var(--dsw-alias-border-l2)",
				background: "var(--dsw-alias-bg-layer-1)",
				color: "var(--dsw-alias-label-secondary)",
				borderRadius: 6,
				padding: "5px 14px",
				fontSize: 12
			},
			primary: {
				font: "inherit",
				cursor: "pointer",
				border: 0,
				borderRadius: 6,
				padding: "5px 16px",
				fontSize: 12,
				color: "var(--dsw-alias-label-inverse, #fff)",
				background: "var(--dsw-alias-state-success-primary)"
			},
			primaryDisabled: {
				opacity: .55,
				cursor: "progress"
			},
			error: {
				fontSize: 12,
				color: "var(--dsw-alias-label-primary)",
				background: "color-mix(in srgb, var(--dsw-alias-state-error-primary) 14%, transparent)",
				borderLeft: "3px solid var(--dsw-alias-state-error-primary)",
				borderRadius: 6,
				padding: "8px 10px"
			},
			success: {
				fontSize: 12,
				color: "var(--dsw-alias-label-primary)",
				background: "color-mix(in srgb, var(--dsw-alias-state-success-primary) 14%, transparent)",
				borderLeft: "3px solid var(--dsw-alias-state-success-primary)",
				borderRadius: 6,
				padding: "8px 10px"
			},
			pre: {
				margin: 0,
				maxHeight: 220,
				overflow: "auto",
				fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace",
				fontSize: 11,
				lineHeight: "16px",
				color: "var(--dsw-alias-label-secondary)",
				background: "var(--dsw-alias-bg-layer-2)",
				border: "1px solid var(--dsw-alias-border-l2)",
				borderRadius: 6,
				padding: "8px 10px",
				whiteSpace: "pre-wrap"
			},
			footer: {
				display: "flex",
				justifyContent: "flex-end",
				gap: 8
			}
		};
		function AddMcpModal(props) {
			const { t, workspace, onClose, onAdded } = props;
			const [json, setJson] = (0, react.useState)("");
			const [target, setTarget] = (0, react.useState)("global");
			const [preview, setPreview] = (0, react.useState)(null);
			const [result, setResult] = (0, react.useState)(null);
			const [busy, setBusy] = (0, react.useState)(null);
			const tokenPromise = (0, react.useRef)(null);
			const ensureToken = (0, react.useCallback)(() => {
				if (!tokenPromise.current) tokenPromise.current = fetch("/api/mcp-skill-panel/token").then((r) => r.json()).then((b) => b?.token ?? null).catch(() => null);
				return tokenPromise.current;
			}, []);
			const post = (0, react.useCallback)(async (path, payload) => {
				const token = await ensureToken();
				const headers = { "content-type": "application/json" };
				if (token) headers["x-panel-token"] = token;
				return await (await fetch(path, {
					method: "POST",
					headers,
					body: JSON.stringify(payload)
				})).json();
			}, [ensureToken]);
			const doPreview = (0, react.useCallback)(async () => {
				setBusy("preview");
				setResult(null);
				setPreview(null);
				try {
					const body = await post("/api/mcp-skill-panel/mcp/preview", { json });
					if (!body.ok || typeof body.yaml !== "string") throw new Error(typeof body.error === "string" ? body.error : "preview failed");
					setPreview({
						names: Array.isArray(body.names) ? body.names : [],
						yaml: body.yaml
					});
				} catch (error) {
					setResult({
						ok: false,
						text: t("ri.addMcpError", { error: error instanceof Error ? error.message : String(error) })
					});
				} finally {
					setBusy(null);
				}
			}, [
				post,
				json,
				t
			]);
			const doAdd = (0, react.useCallback)(async () => {
				if (!json.trim()) return;
				setBusy("add");
				setResult(null);
				try {
					const body = await post("/api/mcp-skill-panel/mcp/add", {
						json,
						target
					});
					if (!body.ok || typeof body.added !== "number") throw new Error(typeof body.error === "string" ? body.error : "add failed");
					onAdded();
					onClose();
				} catch (error) {
					setResult({
						ok: false,
						text: t("ri.addMcpError", { error: error instanceof Error ? error.message : String(error) })
					});
				} finally {
					setBusy(null);
				}
			}, [
				post,
				json,
				target,
				workspace,
				t,
				onAdded,
				onClose
			]);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: C$2.overlay,
				role: "dialog",
				"aria-modal": "true",
				onClick: onClose,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: C$2.modal,
					onClick: (event) => event.stopPropagation(),
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
							style: C$2.title,
							children: t("ri.addMcp")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							style: C$2.hint,
							children: t("ri.addMcpPasteHint")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
							value: json,
							onChange: (event) => setJson(event.target.value),
							placeholder: "{ \"mcpServers\": { \"my-server\": { \"command\": \"…\" } } }",
							style: C$2.textarea,
							rows: 7,
							spellCheck: false
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: C$2.row,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: C$2.label,
									children: t("ri.addMcpTarget")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									style: C$2.tab(target === "global"),
									onClick: () => setTarget("global"),
									children: t("ri.addMcpTargetGlobal")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									style: {
										...C$2.tab(target === "project"),
										...workspace ? {} : {
											opacity: .5,
											cursor: "not-allowed"
										}
									},
									disabled: !workspace,
									onClick: () => setTarget("project"),
									children: t("ri.addMcpTargetProject")
								}),
								target === "project" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: {
										...C$2.hint,
										flex: 1
									},
									children: workspace ? `${t("ri.cwd")}: ${workspace}` : t("ri.addMcpNoWorkspace")
								})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: C$2.row,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: C$2.action,
								disabled: busy !== null,
								onClick: () => void doPreview(),
								children: busy === "preview" ? t("ri.pending") : t("ri.addMcpPreview")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: C$2.hint,
								children: preview ? `${t("ri.addMcpPreviewNames")}: ${preview.names.join(", ")}` : ""
							})]
						}),
						result && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: result.ok ? C$2.success : C$2.error,
							children: result.text
						}),
						preview && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("pre", {
							style: C$2.pre,
							children: preview.yaml
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: C$2.footer,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: C$2.action,
								disabled: busy !== null,
								onClick: onClose,
								children: t("ri.addMcpCancel")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: {
									...C$2.primary,
									...busy !== null ? C$2.primaryDisabled : {}
								},
								disabled: busy !== null,
								onClick: () => void doAdd(),
								children: busy === "add" ? t("ri.pending") : t("ri.addMcpConfirm")
							})]
						})
					]
				})
			});
		}
		//#endregion
		//#region src/client/add-skill.tsx
		/**
		* 创建技能弹窗：名字 / 描述 / 指令（正文）三栏 + 全局/项目目标。
		* 顶部上传区接受单个 SKILL.md / .md 文件 —— 原生解析 frontmatter 预填三栏
		* （零依赖，FileReader.text + 逐行 key: value，不解析 zip）。
		* 指令栏自适应高度：随内容增长，超过上限出滚动条。
		* 全部逻辑（token / 解析 / 提交）在本组件内部，views.tsx 只挂按钮与弹窗。
		*/
		const C$1 = {
			overlay: {
				position: "fixed",
				inset: 0,
				background: "rgba(0, 0, 0, 0.45)",
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				zIndex: 1e3
			},
			modal: {
				width: "min(620px, calc(100vw - 48px))",
				maxHeight: "calc(100vh - 80px)",
				overflowY: "auto",
				background: "var(--dsw-alias-bg-layer-1)",
				border: "1px solid var(--dsw-alias-border-l2)",
				borderRadius: 10,
				padding: "16px 18px",
				display: "flex",
				flexDirection: "column",
				gap: 12,
				boxShadow: "0 8px 30px rgba(0,0,0,0.25)"
			},
			header: {
				display: "flex",
				alignItems: "center",
				justifyContent: "space-between"
			},
			title: {
				margin: 0,
				fontSize: 16,
				fontWeight: 600,
				color: "var(--dsw-alias-label-primary)"
			},
			close: {
				font: "inherit",
				cursor: "pointer",
				border: 0,
				background: "transparent",
				color: "var(--dsw-alias-label-tertiary)",
				fontSize: 16,
				lineHeight: 1,
				padding: 4
			},
			dropzone: (drag) => ({
				border: `1px dashed ${drag ? "var(--dsw-alias-state-info-primary, #4a90d9)" : "var(--dsw-alias-border-l2)"}`,
				borderRadius: 8,
				padding: "18px 16px",
				textAlign: "center",
				cursor: "pointer",
				background: drag ? "color-mix(in srgb, var(--dsw-alias-state-info-primary, #4a90d9) 8%, transparent)" : "transparent",
				display: "flex",
				flexDirection: "column",
				alignItems: "center",
				gap: 6
			}),
			dropIcon: {
				fontSize: 22,
				color: "var(--dsw-alias-label-secondary)"
			},
			dropTitle: {
				margin: 0,
				fontSize: 13,
				fontWeight: 600,
				color: "var(--dsw-alias-label-primary)"
			},
			dropDesc: {
				margin: 0,
				fontSize: 11,
				lineHeight: "16px",
				color: "var(--dsw-alias-label-tertiary)"
			},
			label: {
				display: "flex",
				alignItems: "center",
				gap: 4,
				margin: "0 0 4px",
				fontSize: 12,
				fontWeight: 600,
				color: "var(--dsw-alias-label-primary)"
			},
			required: { color: "var(--dsw-alias-state-error-primary)" },
			input: {
				font: "inherit",
				width: "100%",
				boxSizing: "border-box",
				background: "var(--dsw-alias-bg-layer-2)",
				color: "var(--dsw-alias-label-primary)",
				border: "1px solid var(--dsw-alias-border-l2)",
				borderRadius: 6,
				padding: "7px 10px",
				fontSize: 12
			},
			textarea: {
				font: "inherit",
				width: "100%",
				boxSizing: "border-box",
				fontFamily: "inherit",
				background: "var(--dsw-alias-bg-layer-2)",
				color: "var(--dsw-alias-label-primary)",
				border: "1px solid var(--dsw-alias-border-l2)",
				borderRadius: 6,
				padding: "7px 10px",
				fontSize: 12,
				lineHeight: "18px",
				resize: "vertical",
				minHeight: 64
			},
			bodyTextarea: {
				overflowY: "auto",
				resize: "none",
				minHeight: 160,
				maxHeight: 340,
				fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace",
				whiteSpace: "pre-wrap"
			},
			row: {
				display: "flex",
				alignItems: "center",
				gap: 8
			},
			hint: {
				margin: 0,
				fontSize: 11,
				color: "var(--dsw-alias-label-tertiary)"
			},
			tab: (active) => ({
				font: "inherit",
				cursor: "pointer",
				border: "1px solid",
				borderRadius: 6,
				padding: "4px 14px",
				fontSize: 12,
				fontWeight: active ? 600 : 400,
				color: active ? "var(--dsw-alias-label-primary)" : "var(--dsw-alias-label-tertiary)",
				background: active ? "color-mix(in srgb, var(--dsw-alias-state-info-primary, #4a90d9) 16%, transparent)" : "transparent",
				borderColor: active ? "var(--dsw-alias-state-info-primary, #4a90d9)" : "var(--dsw-alias-border-l2)"
			}),
			action: {
				font: "inherit",
				cursor: "pointer",
				border: "1px solid var(--dsw-alias-border-l2)",
				background: "var(--dsw-alias-bg-layer-1)",
				color: "var(--dsw-alias-label-secondary)",
				borderRadius: 6,
				padding: "5px 16px",
				fontSize: 12
			},
			primary: {
				font: "inherit",
				cursor: "pointer",
				border: 0,
				borderRadius: 6,
				padding: "5px 16px",
				fontSize: 12,
				color: "var(--dsw-alias-label-inverse, #fff)",
				background: "var(--dsw-alias-state-success-primary)"
			},
			disabledButton: {
				opacity: .55,
				cursor: "progress"
			},
			error: {
				fontSize: 12,
				color: "var(--dsw-alias-label-primary)",
				background: "color-mix(in srgb, var(--dsw-alias-state-error-primary) 14%, transparent)",
				borderLeft: "3px solid var(--dsw-alias-state-error-primary)",
				borderRadius: 6,
				padding: "8px 10px"
			},
			success: {
				fontSize: 12,
				color: "var(--dsw-alias-label-primary)",
				background: "color-mix(in srgb, var(--dsw-alias-state-success-primary) 14%, transparent)",
				borderLeft: "3px solid var(--dsw-alias-state-success-primary)",
				borderRadius: 6,
				padding: "8px 10px",
				wordBreak: "break-all"
			},
			footer: {
				display: "flex",
				justifyContent: "flex-end",
				gap: 8
			}
		};
		/** 解析单个 SKILL.md 文本：frontmatter 的 name/description + 正文（零依赖逐行解析）。 */
		function parseSkillMd(text) {
			const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
			if (!m) return { body: text };
			const fields = {};
			for (const line of m[1].split(/\r?\n/)) {
				const km = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
				if (!km) continue;
				let value = km[2].trim();
				if (value.startsWith("\"") && value.endsWith("\"") && value.length >= 2 || value.startsWith("'") && value.endsWith("'") && value.length >= 2) value = value.slice(1, -1);
				fields[km[1].toLowerCase()] = value;
			}
			return {
				name: fields.name || void 0,
				description: fields.description || void 0,
				body: text.slice(m[0].length)
			};
		}
		function AddSkillModal(props) {
			const { t, workspace, onClose, onAdded } = props;
			const [name, setName] = (0, react.useState)("");
			const [description, setDescription] = (0, react.useState)("");
			const [body, setBody] = (0, react.useState)("");
			const [target, setTarget] = (0, react.useState)("global");
			const [drag, setDrag] = (0, react.useState)(false);
			const [result, setResult] = (0, react.useState)(null);
			const [busy, setBusy] = (0, react.useState)(false);
			const bodyRef = (0, react.useRef)(null);
			const fileRef = (0, react.useRef)(null);
			const tokenPromise = (0, react.useRef)(null);
			const ensureToken = (0, react.useCallback)(() => {
				if (!tokenPromise.current) tokenPromise.current = fetch("/api/mcp-skill-panel/token").then((r) => r.json()).then((b) => b?.token ?? null).catch(() => null);
				return tokenPromise.current;
			}, []);
			/** 指令栏自适应高度：内容增长撑开，超过 maxHeight 后内部滚动（出现滚动条）。 */
			const autoResize = (0, react.useCallback)(() => {
				const el = bodyRef.current;
				if (!el) return;
				el.style.height = "auto";
				el.style.height = `${Math.min(el.scrollHeight, 340)}px`;
			}, []);
			const onChangeBody = (0, react.useCallback)((value) => {
				setBody(value);
				autoResize();
			}, [autoResize]);
			/** 上传 .md：原生解析 frontmatter 预填名字/描述，其余进指令栏。 */
			const onFile = (0, react.useCallback)((file) => {
				if (!file) return;
				file.text().then((text) => {
					const parsed = parseSkillMd(text);
					if (parsed.name && isValidSkillNameClient(parsed.name)) setName(parsed.name);
					if (parsed.description) setDescription(parsed.description);
					setBody(parsed.body);
					setResult(null);
					requestAnimationFrame(autoResize);
				}).catch((error) => {
					setResult({
						ok: false,
						text: t("ri.addSkillError", { error: error instanceof Error ? error.message : String(error) })
					});
				});
			}, [autoResize, t]);
			const nameValid = isValidSkillNameClient(name);
			const submit = (0, react.useCallback)(async () => {
				if (!nameValid || description.trim().length === 0 || body.trim().length === 0) return;
				setBusy(true);
				setResult(null);
				try {
					const token = await ensureToken();
					const headers = { "content-type": "application/json" };
					if (token) headers["x-panel-token"] = token;
					const data = await (await fetch("/api/mcp-skill-panel/skill/add", {
						method: "POST",
						headers,
						body: JSON.stringify({
							name,
							description,
							body,
							target,
							workspace: workspace ?? void 0
						})
					})).json();
					if (!data.ok || !data.path) throw new Error(data.error ?? "add skill failed");
					onAdded();
					onClose();
				} catch (error) {
					setResult({
						ok: false,
						text: t("ri.addSkillError", { error: error instanceof Error ? error.message : String(error) })
					});
				} finally {
					setBusy(false);
				}
			}, [
				nameValid,
				name,
				description,
				body,
				target,
				workspace,
				ensureToken,
				t,
				onAdded,
				onClose
			]);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: C$1.overlay,
				role: "dialog",
				"aria-modal": "true",
				onClick: onClose,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: C$1.modal,
					onClick: (event) => event.stopPropagation(),
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: C$1.header,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
								style: C$1.title,
								children: t("ri.addSkill")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: C$1.close,
								"aria-label": t("ri.addSkillCancel"),
								onClick: onClose,
								children: "✕"
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: C$1.dropzone(drag),
							onClick: () => fileRef.current?.click(),
							onDragOver: (event) => {
								event.preventDefault();
								setDrag(true);
							},
							onDragLeave: () => setDrag(false),
							onDrop: (event) => {
								event.preventDefault();
								setDrag(false);
								onFile(event.dataTransfer.files?.[0]);
							},
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: C$1.dropIcon,
									children: "⬆"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									style: C$1.dropTitle,
									children: t("ri.addSkillDropTitle")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									style: C$1.dropDesc,
									children: t("ri.addSkillDropDesc")
								})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							ref: fileRef,
							type: "file",
							accept: ".md,.markdown,text/markdown",
							style: { display: "none" },
							onChange: (event) => {
								onFile(event.target.files?.[0]);
								event.target.value = "";
							}
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
								style: C$1.label,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: C$1.required,
									children: "*"
								}), t("ri.addSkillName")]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								value: name,
								onChange: (event) => setName(event.target.value),
								placeholder: t("ri.addSkillNamePh"),
								style: C$1.input,
								spellCheck: false
							}),
							name.length > 0 && !nameValid && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								style: {
									...C$1.hint,
									color: "var(--dsw-alias-state-error-primary)",
									marginTop: 4
								},
								children: t("ri.addSkillNameInvalid")
							})
						] }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
							style: C$1.label,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: C$1.required,
								children: "*"
							}), t("ri.addSkillDesc")]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
							value: description,
							onChange: (event) => setDescription(event.target.value),
							placeholder: t("ri.addSkillDescPh"),
							style: C$1.textarea,
							rows: 2
						})] }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
							style: C$1.label,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: C$1.required,
								children: "*"
							}), t("ri.addSkillBody")]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
							ref: bodyRef,
							value: body,
							onChange: (event) => onChangeBody(event.target.value),
							placeholder: t("ri.addSkillBodyPh"),
							style: {
								...C$1.textarea,
								...C$1.bodyTextarea
							},
							spellCheck: false
						})] }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: C$1.row,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: C$1.label,
									children: t("ri.addMcpTarget")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									style: C$1.tab(target === "global"),
									onClick: () => setTarget("global"),
									children: t("ri.addMcpTargetGlobal")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									style: {
										...C$1.tab(target === "project"),
										...workspace ? {} : {
											opacity: .5,
											cursor: "not-allowed"
										}
									},
									disabled: !workspace,
									onClick: () => setTarget("project"),
									children: t("ri.addMcpTargetProject")
								}),
								target === "project" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: {
										...C$1.hint,
										flex: 1,
										overflow: "hidden",
										textOverflow: "ellipsis",
										whiteSpace: "nowrap"
									},
									children: workspace ?? t("ri.addMcpNoWorkspace")
								})
							]
						}),
						result && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: result.ok ? C$1.success : C$1.error,
							children: result.text
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: C$1.footer,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: C$1.action,
								disabled: busy,
								onClick: onClose,
								children: t("ri.addSkillCancel")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: {
									...C$1.primary,
									...busy || !nameValid || !description.trim() || !body.trim() ? C$1.disabledButton : {}
								},
								disabled: busy || !nameValid || !description.trim().length || !body.trim().length,
								onClick: () => void submit(),
								children: busy ? t("ri.pending") : t("ri.addSkillConfirm")
							})]
						})
					]
				})
			});
		}
		/** 客户端本地 kebab-case 校验（与服务端 preset.isValidSkillName 同规则）。 */
		function isValidSkillNameClient(name) {
			return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name);
		}
		//#endregion
		//#region src/session-scope.ts
		/**
		* 面板「会话作用域」纯逻辑（零 import —— 与 row-display / preset-text 同模式，独立产物
		* lib/session-scope.js 供 scripts/selftest-mcp.mjs 直接 import 自测）。
		*
		* 背景：面板注册在**进程级全局**的 `settings.section` 槽位，此前它发的所有请求都不带
		* session，于是 host 只能按 `roots[0]` 解析会话（src/routes.ts:950 的 queryParam 缺省）——
		* 多会话并存时，面板显示的是「启动期那个会话」的数据，而用户正在用的是另一个会话。
		*
		* host 侧**一直支持**会话透传：`?session=`（/state、/models）与 body 里的 `session`
		* （/skill/toggle、/mcp/toolBulk）。所以本模块只负责「把当前会话安全地拼进请求」，
		* 不引入任何新端点、不改变任何 host 语义。
		*
		* 硬契约（也是「可独立 revert」的根据）：**取不到会话时，三个函数都必须让调用方产出与
		* 「不透传」逐字节相同的请求** —— 不加查询串、不加 body 键。
		*/
		/** 归一化宿主给出的会话 id：非字符串 / 空串 / 全空白一律视为「无会话」。 */
		function readCurrentSession(value) {
			if (typeof value !== "string") return void 0;
			const trimmed = value.trim();
			return trimmed.length > 0 ? trimmed : void 0;
		}
		/**
		* 把会话 id 追加进查询串。
		* 无会话 → 原样返回 path（逐字节不变）；有会话 → 按 path 是否已含 `?` 选分隔符并 urlencode。
		*/
		function withSessionParam(path, session) {
			if (!session) return path;
			return `${path}${path.includes("?") ? "&" : "?"}session=${encodeURIComponent(session)}`;
		}
		/** POST body 的会话字段：无会话时返回空对象，展开后不新增任何键。 */
		function sessionField(session) {
			return session ? { session } : {};
		}
		//#endregion
		//#region src/client/theme.ts
		/** 面板专用样式：只用宿主主题变量，明暗主题由宿主切换时自动跟随。 */
		const PANEL_CSS = `
.ri-shell {
  --ri-blue: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #4d6bfe));
  --ri-surface: var(--dsw-alias-bg-layer-1);
  --ri-subtle: color-mix(in srgb, var(--dsw-alias-label-primary) 3.6%, transparent);
  --ri-line: color-mix(in srgb, var(--dsw-alias-label-primary) 9%, transparent);
  --ri-line-strong: color-mix(in srgb, var(--dsw-alias-label-primary) 15%, transparent);
  --ri-muted: var(--dsw-alias-label-tertiary);
  --ri-shadow: var(--dsw-shadow-lv1, 0 1px 2px rgba(0,0,0,.05));
  display: flex; flex-direction: column; gap: 16px; max-width: 800px; padding: 2px; color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-family, inherit); -webkit-font-smoothing: antialiased;
}
.ri-shell *, .ri-shell *::before, .ri-shell *::after { box-sizing: border-box; }
.ri-shell button { font-family: inherit; }
.ri-shell button:focus-visible, .ri-shell summary:focus-visible, .ri-shell input:focus-visible { outline: 2px solid var(--ri-blue); outline-offset: 2px; }
.ri-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding-top: 2px; }
.ri-heading { min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.ri-title { margin: 0; font-size: 22px; line-height: 28px; font-weight: 650; letter-spacing: -.02em; }
.ri-headline { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.ri-liveChip { display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 9px; border-radius: 999px; font-size: 11px; font-weight: 600; color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 82%, var(--dsw-alias-label-primary)); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 11%, transparent); }
.ri-liveChip i { width: 6px; height: 6px; border-radius: 99px; background: var(--dsw-alias-state-success-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-success-primary) 14%, transparent); }
.ri-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; margin: 0; font-size: 12px; line-height: 18px; color: var(--ri-muted); }
.ri-meta b { color: var(--dsw-alias-label-secondary); font-weight: 550; }
.ri-meta code { font-family: var(--ds-font-family-code, ui-monospace, monospace); font-size: 11px; color: var(--dsw-alias-label-secondary); }
.ri-actions { display: flex; align-items: center; gap: 8px; flex: none; }
.ri-btn { appearance: none; height: 32px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 0 12px; border-radius: 9px; border: 1px solid var(--ri-line); background: var(--ri-surface); color: var(--dsw-alias-label-secondary); font-size: 12px; font-weight: 550; line-height: 1; cursor: pointer; white-space: nowrap; transition: background .16s ease, border-color .16s ease, color .16s ease, transform .16s ease; }
.ri-btn:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, var(--ri-surface)); color: var(--dsw-alias-label-primary); border-color: var(--ri-line-strong); }
.ri-btn:active { transform: translateY(1px); }
.ri-btn--primary { background: var(--dsw-alias-button-primary-fill, var(--ri-blue)); border-color: transparent; color: var(--dsw-alias-label-on-color, #fff); box-shadow: 0 1px 2px color-mix(in srgb, var(--ri-blue) 22%, transparent); }
.ri-btn--primary:hover { background: var(--dsw-alias-button-primary-hover, var(--ri-blue)); color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-label-on-color, #fff)); border-color: transparent; }
.ri-btnGlyph { font-size: 15px; font-weight: 400; line-height: 1; margin-top: -1px; }
.ri-tabs { display: inline-flex; align-self: flex-start; align-items: center; gap: 3px; padding: 4px; border-radius: 12px; background: var(--ri-subtle); }
.ri-tab { appearance: none; border: 0; background: transparent; color: var(--dsw-alias-label-tertiary); height: 30px; padding: 0 15px; border-radius: 9px; font-size: 12px; font-weight: 550; cursor: pointer; transition: all .16s ease; }
.ri-tab:hover { color: var(--dsw-alias-label-primary); }
.ri-tab[aria-selected='true'] { color: var(--dsw-alias-label-primary); background: var(--ri-surface); box-shadow: var(--ri-shadow); font-weight: 650; }
.ri-alert { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 12px; border-radius: 10px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 22%, transparent); }
.ri-alert--severe { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 25%, transparent); }
.ri-alert button { border: 0; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; font-size: 12px; padding: 2px 6px; }
.ri-overview { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.ri-metric { position: relative; display: flex; flex-direction: column; gap: 9px; min-width: 0; padding: 13px 14px 12px; border-radius: 14px; background: var(--ri-subtle); border: 1px solid var(--ri-line); overflow: hidden; }
.ri-metric--accent { background: color-mix(in srgb, var(--ri-blue) 7%, transparent); border-color: color-mix(in srgb, var(--ri-blue) 17%, transparent); }
.ri-metricTop { display: flex; align-items: center; gap: 6px; color: var(--ri-muted); font-size: 11px; font-weight: 550; letter-spacing: .02em; }
.ri-metricTop i { width: 6px; height: 6px; border-radius: 50%; background: currentColor; opacity: .8; }
.ri-metric--accent .ri-metricTop { color: var(--ri-blue); }
.ri-metricValue { display: flex; align-items: baseline; gap: 5px; font-size: 24px; line-height: 26px; font-weight: 650; letter-spacing: -.03em; color: var(--dsw-alias-label-primary); }
.ri-metricValue small { font-size: 12px; font-weight: 450; letter-spacing: 0; color: var(--ri-muted); }
.ri-metricFoot { font-size: 11px; line-height: 16px; color: var(--ri-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ri-feature { position: relative; display: flex; align-items: flex-start; gap: 13px; padding: 15px 16px; border-radius: 16px; background: linear-gradient(135deg, color-mix(in srgb, var(--ri-blue) 8%, var(--ri-surface)), var(--ri-surface) 58%); border: 1px solid color-mix(in srgb, var(--ri-blue) 20%, var(--ri-line)); }
.ri-featureIcon { width: 38px; height: 38px; flex: none; display: grid; place-items: center; border-radius: 11px; background: color-mix(in srgb, var(--ri-blue) 12%, transparent); color: var(--ri-blue); font-size: 18px; line-height: 1; }
.ri-featureBody { flex: 1; min-width: 0; }
.ri-featureHead { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; min-height: 24px; }
.ri-featureTitle { margin: 0; font-size: 14px; line-height: 22px; font-weight: 650; letter-spacing: -.01em; }
.ri-featureDesc { margin: 3px 0 0; font-size: 12px; line-height: 19px; color: var(--dsw-alias-label-secondary); }
.ri-switch { appearance: none; flex: none; width: 38px; height: 22px; margin-top: 1px; padding: 2px; border-radius: 999px; border: 0; background: color-mix(in srgb, var(--dsw-alias-label-primary) 22%, transparent); cursor: pointer; transition: background .2s ease; }
.ri-switch span { display: block; width: 18px; height: 18px; border-radius: 50%; background: var(--dsw-alias-switch-thumb, var(--dsw-alias-bg-layer-1)); box-shadow: 0 1px 3px rgba(0,0,0,.2); transition: transform .2s cubic-bezier(.2,.8,.2,1); }
.ri-switch[aria-checked='true'] { background: var(--ri-blue); }
.ri-switch[aria-checked='true'] span { transform: translateX(16px); }
.ri-switch:disabled { opacity: .55; cursor: progress; }
.ri-choice { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-top: 11px; }
.ri-choiceLabel { font-size: 12px; font-weight: 550; color: var(--dsw-alias-label-secondary); }
.ri-seg { display: inline-flex; gap: 2px; padding: 3px; border-radius: 9px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); }
.ri-segBtn { appearance: none; border: 0; border-radius: 7px; background: transparent; color: var(--dsw-alias-label-tertiary); padding: 4px 10px; font-size: 11px; font-weight: 550; line-height: 16px; cursor: pointer; white-space: nowrap; transition: all .16s ease; }
.ri-segBtn:hover { color: var(--dsw-alias-label-primary); }
.ri-segBtn[aria-pressed='true'], .ri-segBtn[aria-checked='true'] { background: var(--ri-surface); color: var(--ri-blue); box-shadow: var(--ri-shadow); font-weight: 650; }
.ri-segBtn:disabled { opacity: .55; cursor: progress; }
.ri-choiceHint { margin: 7px 0 0; font-size: 11px; line-height: 17px; color: var(--ri-muted); }
.ri-sectionHead { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 2px; }
.ri-sectionTitle { display: flex; align-items: center; gap: 8px; margin: 0; font-size: 14px; font-weight: 650; letter-spacing: -.01em; }
.ri-count { display: inline-grid; place-items: center; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 7px; background: var(--ri-subtle); color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 600; }
.ri-search { position: relative; display: flex; align-items: center; width: 180px; max-width: 52%; }
.ri-search svg { position: absolute; left: 9px; width: 14px; height: 14px; color: var(--ri-muted); pointer-events: none; }
.ri-search input { width: 100%; height: 30px; padding: 0 10px 0 29px; border-radius: 9px; border: 1px solid var(--ri-line); background: var(--ri-surface); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; outline: none; }
.ri-search input::placeholder { color: var(--ri-muted); }
.ri-search input:focus { border-color: var(--ri-blue); box-shadow: 0 0 0 3px color-mix(in srgb, var(--ri-blue) 12%, transparent); }
.ri-serverGrid { display: flex; flex-direction: column; gap: 8px; }
.ri-server { border-radius: 13px; background: var(--ri-surface); border: 1px solid var(--ri-line); transition: border-color .16s ease, box-shadow .16s ease, background .16s ease; }
.ri-server:hover { border-color: var(--ri-line-strong); }
.ri-server[data-open='true'] { border-color: color-mix(in srgb, var(--ri-blue) 23%, var(--ri-line)); box-shadow: var(--ri-shadow); }
.ri-serverTop { appearance: none; width: 100%; display: flex; align-items: center; gap: 12px; padding: 12px 13px; border: 0; border-radius: 13px; background: transparent; color: inherit; text-align: left; cursor: pointer; }
.ri-serverTop:hover .ri-serverName { color: var(--ri-blue); }
.ri-avatar { flex: none; width: 38px; height: 38px; display: grid; place-items: center; border-radius: 10px; background: color-mix(in srgb, var(--ri-blue) 9%, transparent); color: var(--ri-blue); font-size: 12px; font-weight: 700; letter-spacing: .03em; text-transform: uppercase; }
.ri-avatar--http { background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent); color: var(--dsw-alias-state-success-primary); }
.ri-serverMain { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.ri-serverTitleRow { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 8px; }
.ri-serverName { font-size: 13px; line-height: 19px; font-weight: 650; letter-spacing: -.01em; transition: color .15s ease; }
.ri-pill { display: inline-flex; align-items: center; gap: 5px; height: 21px; padding: 0 8px; border-radius: 999px; font-size: 10.5px; font-weight: 600; line-height: 1; white-space: nowrap; background: var(--ri-subtle); color: var(--dsw-alias-label-secondary); }
.ri-pill i { width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
.ri-pill--ok { color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 84%, var(--dsw-alias-label-primary)); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 11%, transparent); }
.ri-pill--warn { color: var(--dsw-alias-state-warn-label, var(--dsw-alias-state-warn-primary)); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 11%, transparent); }
.ri-pill--error { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }
.ri-pill--blue { color: var(--ri-blue); background: color-mix(in srgb, var(--ri-blue) 10%, transparent); }
.ri-serverMeta { display: flex; align-items: center; flex-wrap: wrap; gap: 2px 7px; font-size: 11.5px; line-height: 17px; color: var(--ri-muted); }
.ri-serverMeta b { color: var(--dsw-alias-label-secondary); font-weight: 550; }
.ri-sep { opacity: .55; }
.ri-chevron svg { width: 15px; height: 15px; }
.ri-chevron { flex: none; width: 26px; height: 26px; display: grid; place-items: center; border-radius: 8px; color: var(--ri-muted); transition: transform .18s ease, background .15s ease, color .15s ease; }
.ri-serverTop:hover .ri-chevron { background: var(--ri-subtle); color: var(--dsw-alias-label-primary); }
.ri-server[data-open='true'] .ri-chevron { transform: rotate(180deg); color: var(--ri-blue); }
.ri-serverBody { margin: 0 13px; padding: 12px 0 13px 50px; border-top: 1px solid var(--ri-line); display: flex; flex-direction: column; gap: 9px; }
.ri-serverBody .ri-toolBar { margin-top: 0 !important; gap: 6px !important; }
.ri-serverBody .ri-filterInput { flex: 1 1 150px !important; height: 28px; padding: 0 9px !important; border-radius: 8px !important; border: 1px solid var(--ri-line) !important; background: var(--ri-surface) !important; font-size: 11.5px !important; color: var(--dsw-alias-label-primary) !important; outline: none; }
.ri-serverBody .ri-filterInput:focus { border-color: var(--ri-blue) !important; }
.ri-miniBtn { appearance: none; display: inline-flex; align-items: center; height: 27px; padding: 0 9px; border-radius: 8px; border: 1px solid var(--ri-line); background: var(--ri-surface); color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 500; cursor: pointer; white-space: nowrap; transition: all .15s ease; }
.ri-miniBtn:hover { color: var(--dsw-alias-label-primary); background: var(--ri-subtle); border-color: var(--ri-line-strong); }
.ri-miniBtn:disabled { opacity: .48; cursor: default; }
.ri-toolList { display: flex; flex-direction: column; margin-top: 0 !important; border-top: 1px solid var(--ri-line) !important; padding-top: 4px !important; max-height: 270px !important; gap: 0 !important; }
.ri-toolRow { display: grid !important; grid-template-columns: auto minmax(90px, .45fr) minmax(0, 1fr); align-items: center; gap: 8px !important; padding: 6px 0; border-bottom: 1px solid color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent); min-width: 0; }
.ri-toolRow:last-child { border-bottom: 0; }
.ri-toolBtn { appearance: none; height: 23px; padding: 0 8px; border-radius: 999px; border: 1px solid var(--ri-line); background: transparent; color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 500; cursor: pointer; white-space: nowrap; transition: all .15s ease; }
.ri-toolBtn:hover { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, transparent); }
.ri-toolBtn[data-disabled='true'] { color: var(--dsw-alias-state-success-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 32%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 7%, transparent); }
.ri-toolBtn:disabled { opacity: .5; cursor: progress; }
.ri-toolName { font-family: var(--ds-font-family-code, ui-monospace, monospace); font-size: 11.5px; font-weight: 550; color: var(--dsw-alias-label-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ri-toolDesc { font-size: 11.5px; color: var(--ri-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.ri-toolFoot { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.ri-textBtn { appearance: none; display: inline-flex; align-items: center; gap: 5px; border: 0; background: transparent; padding: 2px 0; color: var(--dsw-alias-label-tertiary); font-size: 11.5px; cursor: pointer; border-radius: 5px; transition: color .15s ease; }
.ri-textBtn:hover { color: var(--dsw-alias-label-primary); }
.ri-toolCountNote { font-size: 11px; color: var(--ri-muted); }
.ri-emptyState { padding: 30px 16px; text-align: center; border: 1px dashed var(--ri-line-strong); border-radius: 14px; color: var(--ri-muted); font-size: 12px; }
.ri-advanced { border-radius: 13px; background: var(--ri-subtle); border: 1px solid var(--ri-line); overflow: hidden; }
.ri-advanced > summary { list-style: none; display: flex; align-items: center; gap: 10px; padding: 12px 14px; cursor: pointer; user-select: none; }
.ri-advanced > summary::-webkit-details-marker { display: none; }
.ri-advGlyph { width: 28px; height: 28px; display: grid; place-items: center; border-radius: 8px; background: var(--ri-surface); color: var(--dsw-alias-label-secondary); font-size: 14px; border: 1px solid var(--ri-line); }
.ri-advText { flex: 1; min-width: 0; display: flex; align-items: baseline; flex-wrap: wrap; column-gap: 8px; }
.ri-advTitle { font-size: 12px; font-weight: 650; color: var(--dsw-alias-label-primary); }
.ri-advSub { font-size: 11px; color: var(--ri-muted); }
.ri-advChev { color: var(--ri-muted); font-size: 12px; transition: transform .18s ease; }
.ri-advanced[open] .ri-advChev { transform: rotate(180deg); }
.ri-advBody { display: flex; flex-direction: column; gap: 10px; padding: 2px 10px 10px; }
.ri-advBody > div { background: var(--ri-surface) !important; border-color: var(--ri-line) !important; border-radius: 11px !important; padding: 11px 12px !important; }
.ri-advBody input[type='range'] { accent-color: var(--ri-blue); }
.ri-legacy .ri-card { background: var(--ri-subtle); }
@media (max-width: 640px) { .ri-overview { grid-template-columns: repeat(2, minmax(0, 1fr)); } .ri-header { flex-wrap: wrap; } .ri-serverBody { padding-left: 12px; } .ri-toolRow { grid-template-columns: auto 1fr; } .ri-toolDesc { grid-column: 1 / -1; white-space: normal; } }
@media (prefers-reduced-motion: reduce) { .ri-shell *, .ri-shell *::before, .ri-shell *::after { transition: none !important; } }
`;
		//#endregion
		//#region src/client/views.tsx
		/**
		* MCP 与技能管理面板：MCP 服务器 / 技能 双标签页，统计头 + 卡片 + 启停开关。
		* 样式全部 JS 内联（宿主全局 CSS 可能覆盖注入的 class），颜色走 --dsw-alias-* 主题变量。
		* 视图形状类型来自 shared-types（与 host 单一来源，type-only import 不打包）。
		*/
		const C = {
			page: {
				display: "flex",
				flexDirection: "column",
				gap: "12px",
				maxWidth: "760px",
				padding: "4px 2px"
			},
			header: {
				display: "flex",
				alignItems: "center",
				justifyContent: "space-between",
				gap: "8px"
			},
			title: {
				margin: 0,
				fontSize: 18,
				fontWeight: 600,
				color: "var(--dsw-alias-label-primary)"
			},
			meta: {
				margin: "2px 0 0",
				fontSize: 12,
				color: "var(--dsw-alias-label-tertiary)"
			},
			refresh: {
				font: "inherit",
				cursor: "pointer",
				border: "1px solid var(--dsw-alias-border-l2)",
				background: "var(--dsw-alias-bg-layer-1)",
				color: "var(--dsw-alias-label-secondary)",
				borderRadius: 6,
				padding: "5px 12px",
				fontSize: 12
			},
			tabs: {
				display: "flex",
				gap: "18px",
				borderBottom: "1px solid var(--dsw-alias-border-l2)",
				alignItems: "flex-end"
			},
			tab: (active) => ({
				font: "inherit",
				cursor: "pointer",
				background: "transparent",
				border: 0,
				padding: "7px 1px 9px",
				fontSize: 13,
				lineHeight: "20px",
				color: active ? "var(--dsw-alias-label-primary)" : "var(--dsw-alias-label-tertiary)",
				borderBottom: active ? "2px solid var(--dsw-alias-label-primary)" : "2px solid transparent",
				marginBottom: -1
			}),
			stats: {
				display: "flex",
				gap: "8px",
				flexWrap: "wrap"
			},
			stat: {
				flex: "1 1 0",
				minWidth: 120,
				background: "var(--dsw-alias-bg-layer-1)",
				border: "1px solid var(--dsw-alias-border-l2)",
				borderRadius: 8,
				padding: "10px 12px",
				display: "flex",
				flexDirection: "column",
				gap: 2
			},
			statValue: {
				fontSize: 18,
				fontWeight: 600,
				color: "var(--dsw-alias-label-primary)"
			},
			statLabel: {
				fontSize: 11,
				color: "var(--dsw-alias-label-tertiary)"
			},
			card: {
				background: "var(--dsw-alias-bg-layer-1)",
				border: "1px solid var(--dsw-alias-border-l2)",
				borderRadius: 8,
				padding: "10px 12px",
				display: "flex",
				flexDirection: "column",
				gap: 4
			},
			cardTop: {
				display: "flex",
				alignItems: "center",
				justifyContent: "space-between",
				gap: "8px"
			},
			cardTitle: {
				margin: 0,
				fontSize: 14,
				fontWeight: 600,
				color: "var(--dsw-alias-label-primary)",
				display: "flex",
				alignItems: "center",
				gap: 8
			},
			cardDesc: {
				margin: 0,
				fontSize: 12,
				color: "var(--dsw-alias-label-secondary)",
				lineHeight: "18px"
			},
			cardMeta: {
				fontSize: 11,
				color: "var(--dsw-alias-label-tertiary)"
			},
			badge: (color, bg) => ({
				fontSize: 11,
				lineHeight: "16px",
				padding: "0 7px",
				borderRadius: 999,
				color,
				background: bg,
				whiteSpace: "nowrap"
			}),
			toggle: (disabled) => ({
				font: "inherit",
				cursor: "pointer",
				border: 0,
				borderRadius: 6,
				padding: "4px 12px",
				fontSize: 12,
				color: "var(--dsw-alias-label-inverse, #fff)",
				background: disabled ? "var(--dsw-alias-state-success-primary)" : "var(--dsw-alias-state-error-primary)",
				whiteSpace: "nowrap"
			}),
			toggleDisabled: {
				opacity: .55,
				cursor: "progress"
			},
			hint: {
				margin: 0,
				fontSize: 11,
				color: "var(--dsw-alias-label-tertiary)"
			},
			error: {
				fontSize: 12,
				color: "var(--dsw-alias-label-primary)",
				background: "color-mix(in srgb, var(--dsw-alias-state-error-primary) 14%, transparent)",
				borderLeft: "3px solid var(--dsw-alias-state-error-primary)",
				borderRadius: 6,
				padding: "8px 10px"
			},
			empty: {
				fontSize: 13,
				color: "var(--dsw-alias-label-tertiary)",
				padding: "16px 0",
				textAlign: "center"
			},
			warn: {
				display: "flex",
				alignItems: "center",
				justifyContent: "space-between",
				gap: "8px",
				fontSize: 12,
				lineHeight: "18px",
				color: "var(--dsw-alias-label-primary)",
				background: "color-mix(in srgb, var(--dsw-alias-state-warn-primary) 16%, transparent)",
				borderLeft: "3px solid var(--dsw-alias-state-warn-primary)",
				borderRadius: 6,
				padding: "8px 10px"
			},
			warnSevere: {
				color: "var(--dsw-alias-label-primary)",
				background: "color-mix(in srgb, var(--dsw-alias-state-error-primary) 24%, transparent)",
				borderLeft: "3px solid var(--dsw-alias-state-error-primary)",
				fontWeight: 600
			},
			warnDismiss: {
				font: "inherit",
				cursor: "pointer",
				border: 0,
				background: "transparent",
				color: "inherit",
				opacity: .85,
				padding: "2px 6px",
				borderRadius: 4,
				fontSize: 12,
				whiteSpace: "nowrap"
			},
			toolToggleBtn: {
				font: "inherit",
				cursor: "pointer",
				border: 0,
				background: "transparent",
				color: "var(--dsw-alias-label-tertiary)",
				padding: "2px 2px",
				fontSize: 12,
				alignSelf: "flex-start"
			},
			modalMask: {
				position: "fixed",
				inset: 0,
				background: "rgba(0,0,0,0.45)",
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				zIndex: 1e3
			},
			modal: {
				background: "var(--dsw-alias-bg-layer-1)",
				border: "1px solid var(--dsw-alias-border-l2)",
				borderRadius: 10,
				padding: 16,
				width: "min(560px, 92vw)",
				maxHeight: "86vh",
				overflowY: "auto",
				display: "flex",
				flexDirection: "column",
				gap: 8
			},
			cfgField: {
				display: "flex",
				flexDirection: "column",
				gap: 2
			},
			cfgLabel: {
				fontSize: 12,
				color: "var(--dsw-alias-label-tertiary)"
			},
			cfgInput: {
				font: "inherit",
				fontSize: 13,
				padding: "4px 6px",
				borderRadius: 6,
				border: "1px solid var(--dsw-alias-border-l2)",
				background: "color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent)",
				color: "var(--dsw-alias-label-primary)"
			},
			cfgArea: {
				font: "inherit",
				fontSize: 13,
				padding: "4px 6px",
				borderRadius: 6,
				border: "1px solid var(--dsw-alias-border-l2)",
				background: "color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent)",
				color: "var(--dsw-alias-label-primary)",
				resize: "vertical"
			},
			toolList: {
				marginTop: 4,
				borderTop: "1px solid var(--dsw-alias-border-l2)",
				paddingTop: 6,
				display: "flex",
				flexDirection: "column",
				gap: 4,
				maxHeight: 220,
				overflowY: "auto"
			},
			toolRow: {
				display: "flex",
				alignItems: "center",
				gap: 8,
				fontSize: 12
			},
			toolName: {
				flex: "0 0 auto",
				color: "var(--dsw-alias-label-primary)",
				fontWeight: 500
			},
			toolDesc: {
				flex: 1,
				color: "var(--dsw-alias-label-tertiary)",
				overflow: "hidden",
				textOverflow: "ellipsis",
				whiteSpace: "nowrap"
			},
			toolSwitch: (disabled) => ({
				font: "inherit",
				cursor: "pointer",
				border: 0,
				borderRadius: 5,
				padding: "2px 10px",
				fontSize: 11,
				flex: "0 0 auto",
				color: "var(--dsw-alias-label-inverse, #fff)",
				background: disabled ? "var(--dsw-alias-state-success-primary)" : "var(--dsw-alias-state-error-primary)",
				whiteSpace: "nowrap"
			}),
			budgetInput: {
				font: "inherit",
				fontSize: 12,
				width: 76,
				padding: "3px 8px",
				borderRadius: 5,
				border: "1px solid var(--dsw-alias-border-l2)",
				background: "color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent)",
				color: "var(--dsw-alias-label-primary)"
			},
			smallBtn: (busy) => ({
				font: "inherit",
				cursor: busy ? "default" : "pointer",
				opacity: busy ? .55 : 1,
				border: "1px solid var(--dsw-alias-border-l2)",
				background: "var(--dsw-alias-bg-layer-1)",
				color: "var(--dsw-alias-label-secondary)",
				borderRadius: 5,
				padding: "3px 10px",
				fontSize: 11,
				whiteSpace: "nowrap"
			}),
			toolBar: {
				display: "flex",
				alignItems: "center",
				gap: 6,
				flexWrap: "wrap",
				marginTop: 6
			},
			toolFilterInput: {
				font: "inherit",
				fontSize: 12,
				flex: "1 1 160px",
				minWidth: 120,
				padding: "3px 8px",
				borderRadius: 5,
				border: "1px solid var(--dsw-alias-border-l2)",
				background: "color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent)",
				color: "var(--dsw-alias-label-primary)"
			},
			bulkBtn: (busy) => ({
				font: "inherit",
				cursor: busy ? "default" : "pointer",
				opacity: busy ? .55 : 1,
				border: "1px solid var(--dsw-alias-border-l2)",
				background: "var(--dsw-alias-bg-layer-1)",
				color: "var(--dsw-alias-label-secondary)",
				borderRadius: 5,
				padding: "3px 10px",
				fontSize: 11,
				whiteSpace: "nowrap"
			}),
			routeRow: {
				display: "flex",
				alignItems: "center",
				gap: 8,
				padding: "4px 0",
				fontSize: 12,
				borderTop: "1px solid var(--dsw-alias-border-l2)",
				flexWrap: "wrap"
			},
			routeName: {
				flex: "1 1 140px",
				color: "var(--dsw-alias-label-primary)",
				fontWeight: 500,
				overflow: "hidden",
				textOverflow: "ellipsis"
			},
			routeSeg: (active) => ({
				font: "inherit",
				cursor: "pointer",
				border: "1px solid",
				borderRadius: 5,
				padding: "2px 9px",
				fontSize: 11,
				whiteSpace: "nowrap",
				fontWeight: active ? 600 : 400,
				color: active ? "var(--dsw-alias-label-primary)" : "var(--dsw-alias-label-tertiary)",
				background: active ? "var(--dsw-alias-button-ghost-active-fill)" : "transparent",
				borderColor: active ? "var(--dsw-alias-button-ghost-active-border)" : "var(--dsw-alias-border-l2)"
			}),
			routeMark: {
				fontSize: 11,
				fontWeight: 400,
				color: "var(--dsw-alias-label-tertiary)"
			},
			routeExpand: {
				font: "inherit",
				cursor: "pointer",
				border: 0,
				background: "transparent",
				color: "var(--dsw-alias-label-tertiary)",
				padding: "2px 2px",
				fontSize: 11,
				whiteSpace: "nowrap"
			},
			routeModelEmpty: {
				flex: "1 1 140px",
				fontSize: 11,
				color: "var(--dsw-alias-label-tertiary)"
			},
			toolNote: {
				margin: 0,
				fontSize: 11,
				color: "var(--dsw-alias-label-secondary)"
			}
		};
		const MCP_BATCH_DEBOUNCE_MS = 400;
		const CACHE_WARN_MAX_TOOLS = 50;
		const CACHE_WARN_MAX_TOKENS = 1e4;
		const CACHE_WARN_AUTO_DISMISS_MS = 12e3;
		/** 把 mcpManager 的真实状态映射成面向用户的一枚简洁状态胶囊。旧字段只作无运行时信息时的回退。 */
		function runtimeView(row, t) {
			const count = row.runtimeToolCount ?? row.tools;
			switch (row.runtimeState) {
				case "connected": return count > 0 ? {
					label: t("ri.v2.connected"),
					tone: "ok"
				} : {
					label: t("ri.v2.connectedNoTools"),
					tone: "warn",
					title: t("ri.v2.noToolsExposed")
				};
				case "connecting": return {
					label: t("ri.v2.connecting"),
					tone: "blue"
				};
				case "reconnecting": return {
					label: t("ri.v2.reconnecting"),
					tone: "warn",
					title: row.runtimeError
				};
				case "waiting-credentials":
				case "waiting-authorization": return {
					label: t("ri.v2.waiting"),
					tone: "warn",
					title: row.runtimeError
				};
				case "failed":
				case "closed": return {
					label: t("ri.v2.failed"),
					tone: "error",
					title: row.runtimeError
				};
				case void 0:
					if (row.unregistered) return {
						label: t("ri.statusUnregistered"),
						tone: "error",
						title: t("ri.statusUnregisteredHint")
					};
					if (row.status === "active") return {
						label: t("ri.v2.connected"),
						tone: "ok"
					};
					if (row.status === "failed") return {
						label: t("ri.v2.failed"),
						tone: "error"
					};
					return {
						label: t("ri.v2.unknown"),
						tone: "muted"
					};
				default: return {
					label: t("ri.v2.unknown"),
					tone: "muted",
					title: row.runtimeError
				};
			}
		}
		/** 面板顶部只展示四个真值指标：连接、工具、暴露方式、模型可见 MCP 声明数。 */
		function RuntimeOverview({ state, t }) {
			const rows = state.mcp;
			const connected = rows.filter((r) => r.runtimeState === "connected").length;
			const toolRows = rows.filter((r) => r.runtimeState === "connected" && (r.runtimeToolCount ?? 0) > 0);
			const tools = toolRows.reduce((n, r) => n + (r.runtimeToolCount ?? r.tools), 0);
			const progressive = state.autoManageActive.on && state.autoManageMounted && state.middleLayerHides === "all";
			const mode = progressive ? t("ri.v2.mProgressive") : t("ri.v2.mDirect");
			const modeHint = progressive ? t("ri.v2.mProgressiveHint") : t("ri.v2.mDirectHint");
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "ri-overview",
				"aria-label": t("ri.mcpTab"),
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "ri-metric ri-metric--accent",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "ri-metricTop",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("i", {}), t("ri.v2.mRuntime")]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "ri-metricValue",
								children: [connected, /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("small", { children: ["/ ", rows.length] })]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "ri-metricFoot",
								children: t("ri.v2.mRuntimeHint", {
									connected,
									total: rows.length
								})
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "ri-metric",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "ri-metricTop",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("i", {}), t("ri.v2.mTools")]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "ri-metricValue",
								children: tools
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "ri-metricFoot",
								children: t("ri.v2.mToolsHint", { servers: toolRows.length })
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "ri-metric",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "ri-metricTop",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("i", {}), t("ri.v2.mExposure")]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "ri-metricValue",
								children: mode
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "ri-metricFoot",
								children: modeHint
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "ri-metric",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "ri-metricTop",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("i", {}), t("ri.v2.mDeclared")]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "ri-metricValue",
								children: progressive ? "0" : tools
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: "ri-metricFoot",
								children: progressive ? t("ri.v2.mDeclaredHint") : t("ri.v2.mDirectHint")
							})
						]
					})
				]
			});
		}
		function RuntimeInventorySection(props) {
			const { t } = props;
			const sessionsHook = typeof props.useSessions === "function" ? props.useSessions : void 0;
			const currentSession = readCurrentSession(sessionsHook ? sessionsHook((s) => s?.current) : void 0);
			const [tab, setTab] = (0, react.useState)("mcp");
			const [mcp, setMcp] = (0, react.useState)(null);
			const [skills, setSkills] = (0, react.useState)(null);
			const [error, setError] = (0, react.useState)(null);
			const [busy, setBusy] = (0, react.useState)({});
			const [warn, setWarn] = (0, react.useState)(null);
			const warnTimer = react.default.useRef(null);
			const showWarn = (0, react.useCallback)((text, severe) => {
				setWarn({
					text,
					severe
				});
				if (warnTimer.current) clearTimeout(warnTimer.current);
				warnTimer.current = setTimeout(() => setWarn(null), CACHE_WARN_AUTO_DISMISS_MS);
			}, []);
			const [applyMode, setApplyMode] = (0, react.useState)("immediate");
			const [showAdd, setShowAdd] = (0, react.useState)(false);
			const [showAddSkill, setShowAddSkill] = (0, react.useState)(false);
			const mcpSeq = react.default.useRef(0);
			const skillsSeq = react.default.useRef(0);
			const load = (0, react.useCallback)((part) => {
				const ref = part === "mcp" ? mcpSeq : skillsSeq;
				const seq = ++ref.current;
				setError(null);
				fetch(withSessionParam(`/api/mcp-skill-panel/state?part=${part}`, currentSession)).then((res) => res.json()).then((body) => {
					if (!body.ok || !body.state) throw new Error(body.error ?? "bad response");
					if (seq !== ref.current) return;
					if (part === "mcp") setMcp(body.state);
					else setSkills(body.state);
				}).catch((err) => {
					if (seq === ref.current) setError(err instanceof Error ? err.message : String(err));
				});
			}, [currentSession]);
			const loadMcp = (0, react.useCallback)(() => load("mcp"), [load]);
			const loadSkills = (0, react.useCallback)(() => load("skills"), [load]);
			(0, react.useEffect)(() => {
				if (tab === "mcp") loadMcp();
				else loadSkills();
			}, [
				tab,
				loadMcp,
				loadSkills
			]);
			(0, react.useEffect)(() => {
				fetch("/api/mcp-skill-panel/config").then((r) => r.json()).then((b) => {
					if (b.ok && b.applyMode) setApplyMode(b.applyMode);
				}).catch(() => {});
			}, []);
			const hasPending = Boolean(mcp?.mcp?.some((r) => r.pending));
			const tokenPromise = react.default.useRef(null);
			const ensureToken = (0, react.useCallback)(() => {
				if (!tokenPromise.current) tokenPromise.current = fetch("/api/mcp-skill-panel/token").then((r) => r.json()).then((b) => b?.token ?? null).catch(() => null);
				return tokenPromise.current;
			}, []);
			const post = (0, react.useCallback)(async (path, payload, key, onOk) => {
				setBusy((prev) => ({
					...prev,
					[key]: true
				}));
				setError(null);
				const token = await ensureToken();
				const headers = { "content-type": "application/json" };
				if (token) headers["x-panel-token"] = token;
				fetch(path, {
					method: "POST",
					headers,
					body: JSON.stringify({
						...payload,
						...sessionField(currentSession)
					})
				}).then((res) => res.json()).then((body) => {
					if (!body.ok) throw new Error(body.error ?? "toggle failed");
					onOk();
				}).catch((err) => {
					setError(t("ri.toggleError", { error: err instanceof Error ? err.message : String(err) }));
					loadMcp();
					loadSkills();
				}).finally(() => setBusy((prev) => ({
					...prev,
					[key]: false
				})));
			}, [
				t,
				loadMcp,
				loadSkills,
				ensureToken,
				currentSession
			]);
			const mcpBatch = react.default.useRef(/* @__PURE__ */ new Map());
			const mcpBatchTimer = react.default.useRef(null);
			const flushMcpBatch = (0, react.useCallback)(async () => {
				if (mcpBatchTimer.current) {
					clearTimeout(mcpBatchTimer.current);
					mcpBatchTimer.current = null;
				}
				const items = Array.from(mcpBatch.current.values());
				mcpBatch.current.clear();
				if (items.length === 0) return;
				const keys = items.map((it) => `mcp:${it.rowId}`);
				setBusy((prev) => {
					const next = { ...prev };
					for (const k of keys) next[k] = true;
					return next;
				});
				setError(null);
				const token = await ensureToken();
				const headers = { "content-type": "application/json" };
				if (token) headers["x-panel-token"] = token;
				try {
					const body = await (await fetch("/api/mcp-skill-panel/mcp/toggleBatch", {
						method: "POST",
						headers,
						body: JSON.stringify({ toggles: items.map(({ entryId, disabled }) => ({
							entryId,
							disabled
						})) })
					})).json();
					if (!body.ok) throw new Error(body.error ?? "batch toggle failed");
					if (body.failed && body.failed > 0) {
						const firstErr = body.results?.find((r) => r.ok === false)?.error;
						setError(t("ri.toggleError", { error: `batch: ${body.failed} failed${firstErr ? ` — ${firstErr}` : ""}` }));
					}
					loadMcp();
				} catch (err) {
					setError(t("ri.toggleError", { error: err instanceof Error ? err.message : String(err) }));
					loadMcp();
					loadSkills();
				} finally {
					setBusy((prev) => {
						const next = { ...prev };
						for (const k of keys) next[k] = false;
						return next;
					});
				}
			}, [
				t,
				loadMcp,
				loadSkills,
				ensureToken
			]);
			const toggleMcp = (0, react.useCallback)((row) => {
				if (applyMode === "immediate") showWarn(t("ri.cacheWarn"), row.tools > CACHE_WARN_MAX_TOOLS || row.tokens > CACHE_WARN_MAX_TOKENS);
				else showWarn(t("ri.applyDeferredHint"), false);
				const effDisabled = applyMode === "next-session" && row.pending ? row.desired ?? row.disabled : row.disabled;
				mcpBatch.current.set(row.entryId, {
					entryId: row.entryId,
					rowId: row.rowId,
					disabled: !effDisabled
				});
				if (mcpBatchTimer.current) clearTimeout(mcpBatchTimer.current);
				mcpBatchTimer.current = setTimeout(() => void flushMcpBatch(), MCP_BATCH_DEBOUNCE_MS);
			}, [
				showWarn,
				flushMcpBatch,
				applyMode,
				t
			]);
			(0, react.useEffect)(() => () => {
				if (warnTimer.current) clearTimeout(warnTimer.current);
				flushMcpBatch();
			}, [flushMcpBatch]);
			const toggleAutoManage = async () => {
				const next = !(mcp?.autoManage ?? false);
				showWarn(t("ri.cacheWarn"), false);
				setBusy((prev) => ({
					...prev,
					autoManage: true
				}));
				setError(null);
				const token = await ensureToken();
				const headers = { "content-type": "application/json" };
				if (token) headers["x-panel-token"] = token;
				fetch("/api/mcp-skill-panel/config", {
					method: "POST",
					headers,
					body: JSON.stringify({ autoManage: next })
				}).then((res) => res.json()).then((body) => {
					if (!body.ok) throw new Error(body.error ?? "config update failed");
					setMcp((prev) => prev ? {
						...prev,
						autoManage: Boolean(body.autoManage)
					} : prev);
					loadMcp();
				}).catch((err) => {
					setError(t("ri.toggleError", { error: err instanceof Error ? err.message : String(err) }));
				}).finally(() => setBusy((prev) => ({
					...prev,
					autoManage: false
				})));
			};
			const toggleSkill = (row) => {
				showWarn(t("ri.cacheWarn"), false);
				post("/api/mcp-skill-panel/skill/toggle", {
					name: row.name,
					disabled: row.modelInvocable
				}, `skill:${row.name}`, () => {
					setSkills((prev) => prev ? {
						...prev,
						skills: prev.skills.map((s) => s.name === row.name ? {
							...s,
							modelInvocable: !row.modelInvocable,
							userInvocable: s.userInvocable
						} : s),
						skillsModelVisible: prev.skillsModelVisible + (row.modelInvocable ? -1 : 1)
					} : prev);
					loadSkills();
				});
			};
			const mcpStatus = (0, react.useCallback)((row) => {
				if (row.unregistered) return {
					label: t("ri.statusUnregistered"),
					color: "var(--dsw-alias-state-error-primary)",
					bg: "var(--dsw-alias-state-error-secondary)",
					title: t("ri.statusUnregisteredHint")
				};
				switch (row.status) {
					case "active": return {
						label: t("ri.statusActive"),
						color: "var(--dsw-alias-state-success-primary)",
						bg: "var(--dsw-alias-state-success-tertiary)"
					};
					case "disabled": return {
						label: t("ri.statusDisabled"),
						color: "var(--dsw-alias-label-tertiary)",
						bg: "var(--dsw-alias-fill-l2, var(--dsw-alias-bg-layer-2))"
					};
					case "idle": return {
						label: t("ri.statusIdle"),
						color: "var(--dsw-alias-state-warn-primary)",
						bg: "var(--dsw-alias-state-warn-tertiary)"
					};
					default: return {
						label: t("ri.statusFailed"),
						color: "var(--dsw-alias-state-error-primary)",
						bg: "var(--dsw-alias-state-error-secondary)"
					};
				}
			}, [t]);
			const view = tab === "mcp" ? mcp : skills;
			const mv = tab === "mcp" ? mcp : null;
			const sv = tab === "skill" ? skills : null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "ri-shell",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("style", { children: PANEL_CSS }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "ri-header",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "ri-heading",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "ri-headline",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
									className: "ri-title",
									children: t("ri.nav")
								}), mv && mv.autoManageMounted && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: "ri-liveChip",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("i", {}), t("ri.v2.live")]
								})]
							}), view && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
								className: "ri-meta",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [
										t("ri.preset"),
										" ",
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("b", { children: view.preset ?? "—" })
									] }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "ri-sep",
										children: "·"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [
										t("ri.session"),
										" ",
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", {
											title: view.sessionId ?? "",
											children: view.sessionId ? `${view.sessionId.replace(/^session-/, "").slice(0, 8)}…` : "—"
										})
									] })
								]
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "ri-actions",
							children: [tab === "mcp" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
								type: "button",
								className: "ri-btn ri-btn--primary",
								onClick: () => setShowAdd(true),
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "ri-btnGlyph",
									"aria-hidden": "true",
									children: "＋"
								}), t("ri.addMcp")]
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
								type: "button",
								className: "ri-btn ri-btn--primary",
								onClick: () => setShowAddSkill(true),
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "ri-btnGlyph",
									"aria-hidden": "true",
									children: "＋"
								}), t("ri.addSkill")]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "ri-btn",
								onClick: () => {
									flushMcpBatch();
									if (tab === "mcp") loadMcp();
									else loadSkills();
								},
								children: t("ri.refresh")
							})]
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "ri-tabs",
						role: "tablist",
						"aria-label": t("ri.nav"),
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							role: "tab",
							"aria-selected": tab === "mcp",
							className: "ri-tab",
							onClick: () => setTab("mcp"),
							children: t("ri.mcpTab")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							role: "tab",
							"aria-selected": tab === "skill",
							className: "ri-tab",
							onClick: () => setTab("skill"),
							children: t("ri.skillTab")
						})]
					}),
					error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "ri-alert ri-alert--severe",
						role: "alert",
						children: error
					}),
					warn && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: `ri-alert${warn.severe ? " ri-alert--severe" : ""}`,
						role: "status",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: warn.text }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => {
								if (warnTimer.current) clearTimeout(warnTimer.current);
								setWarn(null);
							},
							children: t("ri.cacheWarnDismiss")
						})]
					}),
					!view && !error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "ri-emptyState",
						children: t("ri.loading")
					}),
					mv && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(RuntimeOverview, {
							state: mv,
							t
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(AutoManageCard, {
							on: mv.autoManage,
							hides: mv.middleLayerHides,
							mounted: mv.autoManageMounted,
							busy: Boolean(busy.autoManage),
							t,
							onToggle: toggleAutoManage,
							loadMcp
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(McpPanel, {
							state: mv,
							t,
							busy,
							onToggle: toggleMcp,
							statusOf: mcpStatus,
							applyMode,
							loadMcp,
							session: currentSession
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", {
							className: "ri-advanced",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("summary", { children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "ri-advGlyph",
									"aria-hidden": "true",
									children: "⚙"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: "ri-advText",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "ri-advTitle",
										children: t("ri.v2.advancedTitle")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "ri-advSub",
										children: t("ri.v2.advancedSub")
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "ri-advChev",
									"aria-hidden": "true",
									children: "⌄"
								})
							] }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "ri-advBody",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(BudgetCard, {
										state: mv,
										t,
										loadMcp
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(RouteOverridesCard, {
										state: mv,
										t,
										loadMcp,
										session: currentSession
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ApplyTimingCard, {
										applyMode,
										hasPending,
										busy: Boolean(busy.applyMode),
										t,
										onModeChange: setApplyMode,
										loadMcp,
										ensureToken,
										setError,
										showWarn,
										setBusy
									})
								]
							})]
						})
					] }),
					sv && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "ri-legacy",
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SkillPanel, {
							state: sv,
							t,
							busy,
							onToggle: toggleSkill
						})
					}),
					showAdd && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AddMcpModal, {
						t,
						workspace: mcp?.activeWorkspace ?? mcp?.cwd ?? null,
						onClose: () => setShowAdd(false),
						onAdded: loadMcp
					}),
					showAddSkill && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AddSkillModal, {
						t,
						workspace: skills?.cwd ?? null,
						onClose: () => setShowAddSkill(false),
						onAdded: loadSkills
					})
				]
			});
		}
		/** P2-7：状态徽标小组件（替代散落的 C.badge span 样板）。 */
		function Badge(props) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				style: C.badge(props.color, props.bg),
				title: props.title,
				children: props.children
			});
		}
		function AutoManageCard(props) {
			const { on, hides, mounted, busy, t, onToggle, loadMcp } = props;
			const [hidesBusy, setHidesBusy] = (0, react.useState)(false);
			const [hidesErr, setHidesErr] = (0, react.useState)(null);
			const setHides = (0, react.useCallback)(async (next) => {
				if (next === hides) return;
				setHidesBusy(true);
				setHidesErr(null);
				try {
					await panelPost("/api/mcp-skill-panel/config", { middleLayerHides: next });
					loadMcp();
				} catch (error) {
					setHidesErr(error instanceof Error ? error.message : String(error));
				} finally {
					setHidesBusy(false);
				}
			}, [hides, loadMcp]);
			const showHides = on || mounted;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				className: "ri-feature",
				"aria-label": t("ri.autoManageTitle"),
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "ri-featureIcon",
						"aria-hidden": "true",
						children: "✦"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "ri-featureBody",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "ri-featureHead",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
									className: "ri-featureTitle",
									children: t("ri.autoManageTitle")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: `ri-pill ${on ? "ri-pill--ok" : "ri-pill--muted"}`,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("i", {}), on ? t("ri.autoManageOn") : t("ri.autoManageOff")]
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: "ri-featureDesc",
								children: on ? t("ri.v2.autoOnDesc") : t("ri.v2.autoOffDesc")
							}),
							showHides && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "ri-choice",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "ri-choiceLabel",
										children: t("ri.hidesLabel")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "ri-seg",
										role: "group",
										"aria-label": t("ri.hidesLabel"),
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: "ri-segBtn",
											"aria-pressed": hides === "disabled",
											disabled: hidesBusy,
											onClick: () => void setHides("disabled"),
											children: t("ri.hidesDisabled")
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: "ri-segBtn",
											"aria-pressed": hides === "all",
											disabled: hidesBusy,
											onClick: () => void setHides("all"),
											children: t("ri.hidesAll")
										})]
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: "ri-choiceHint",
									children: hides === "all" ? t("ri.v2.hidesAllDesc") : t("ri.v2.hidesDisabledDesc")
								}),
								hidesErr && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "ri-alert ri-alert--severe",
									role: "alert",
									children: hidesErr
								})
							] })
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						role: "switch",
						"aria-checked": on,
						"aria-label": t("ri.autoManageTitle"),
						className: "ri-switch",
						disabled: busy,
						onClick: onToggle,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {})
					})
				]
			});
		}
		/**
		* 0.6.0 特性 4：按模型覆盖表（三态：跟随总开关 / 强制开 / 强制关）→ `config.autoManageByRoute`。
		*
		* 行集合（2026-09-16 补齐数据源）= **宿主 llm 服务的 provider/模型目录**（本卡片挂载时拉一次
		* `GET /models`）∪ 覆盖表现有键（运行期 ∪ **持久化**）∪ 会话解析出的路由键。
		* 目录的作用：此前用户连「为某个还没在用的模型预置规则」的入口都没有；有了目录，任意
		* provider/模型都可点，不必先切到它。目录拉取失败时降级为「只列键」的旧行为，不阻断卡片。
		*
		* 会话口径（0.6.0 会话透传后）：`session` 由面板根组件从宿主 `useSessions` 取「当前会话」
		* 透传下来（随 `/models` 一起发 `?session=`）。宿主不提供该 prop 或当前无会话时 `session`
		* 为 undefined，请求与旧版本**逐字节相同**，此时 host 按 `roots[0]` 解析会话。
		* 措辞纪律：只有**确实透传了会话**时才可断言「跟随当前会话」，否则仍只能说「面板绑定会话」。
		* 注意：卡片高亮用的是 `state.autoManageActive`（来自 `/state`，随 loadMcp 刷新，本身已按
		* 会话取），目录只提供**可点范围**、与会话无关 —— 故下面的挂载拉取仍是一次性的。
		*/
		function RouteOverridesCard(props) {
			const { state, t, loadMcp, session } = props;
			const [providers, setProviders] = (0, react.useState)([]);
			const [openProvider, setOpenProvider] = (0, react.useState)({});
			const [busyKey, setBusyKey] = (0, react.useState)(null);
			const [err, setErr] = (0, react.useState)(null);
			(0, react.useEffect)(() => {
				let alive = true;
				/** 目录拉取失败的分类文案：401/404 = 宿主没注册这个端点（客户端已更新、宿主进程未重启），
				* 其它状态码只报 `HTTP <status>`（同 handle 的错误码口径：GET 服务错 500 / POST 400）。 */
				const catalogFetchError = (status) => status === 401 || status === 404 ? t("ri.routeCatalogMissingEndpoint") : `HTTP ${status}`;
				fetch(withSessionParam("/api/mcp-skill-panel/models", session)).then(async (res) => {
					if (!res.ok) throw new Error(catalogFetchError(res.status));
					let body;
					try {
						body = JSON.parse(await res.text());
					} catch {
						throw new Error(catalogFetchError(res.status));
					}
					if (body.ok !== true) throw new Error(body.error ?? catalogFetchError(res.status));
					return body;
				}).then((body) => {
					if (!alive) return;
					setProviders(body.providers ?? []);
				}).catch((error) => {
					if (!alive) return;
					setErr(t("ri.routeCatalogFailed", { error: error instanceof Error ? error.message : String(error) }));
				});
				return () => {
					alive = false;
				};
			}, []);
			const setOverride = (0, react.useCallback)(async (key, value) => {
				setBusyKey(key);
				setErr(null);
				try {
					await panelPost("/api/mcp-skill-panel/config", { routeOverride: {
						key,
						value
					} });
					loadMcp();
				} catch (error) {
					setErr(error instanceof Error ? error.message : String(error));
				} finally {
					setBusyKey(null);
				}
			}, [loadMcp]);
			const current = (key) => {
				const value = state.autoManageByRoute[key];
				if (typeof value === "boolean") return value;
				const persisted = state.autoManageByRoutePersisted[key];
				return typeof persisted === "boolean" ? persisted : null;
			};
			const persistedOnly = (key) => !(key in state.autoManageByRoute) && typeof state.autoManageByRoutePersisted[key] === "boolean";
			const segment = (key) => {
				const value = current(key);
				const disabled = busyKey === key;
				const option = (label, target) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					style: {
						...C.routeSeg(value === target),
						...disabled ? C.toggleDisabled : {}
					},
					disabled,
					onClick: () => {
						if (value === target) return;
						setOverride(key, target);
					},
					children: label
				});
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					style: {
						display: "flex",
						gap: 4
					},
					children: [
						option(t("ri.routeInherit"), null),
						option(t("ri.routeOn"), true),
						option(t("ri.routeOff"), false)
					]
				});
			};
			const active = state.autoManageActive;
			const sessionConfirmed = Boolean(session) && state.sessionId === session;
			const activeKeys = [active.provider, active.provider && active.model ? `${active.provider}/${active.model}` : null].filter((key) => typeof key === "string" && key.length > 0);
			const catalogKeys = /* @__PURE__ */ new Set();
			for (const entry of providers) {
				catalogKeys.add(entry.provider);
				for (const model of entry.models) catalogKeys.add(`${entry.provider}/${model.id}`);
			}
			const otherKeys = [.../* @__PURE__ */ new Set([
				...activeKeys,
				...Object.keys(state.autoManageByRoute),
				...Object.keys(state.autoManageByRoutePersisted)
			])].filter((key) => !catalogKeys.has(key));
			const sourceLabel = active.source === "model" ? t("ri.routeSourceModel") : active.source === "provider" ? t("ri.routeSourceProvider") : active.source === "master" ? t("ri.routeSourceMaster") : t("ri.routeSourceNoRoute");
			const routeLabel = active.provider && active.model ? `${active.provider}/${active.model}` : t("ri.routeUnknown");
			const noRoute = active.source === "no-route";
			const currentMark = () => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				style: C.routeMark,
				children: [" · ", t("ri.routeCurrent")]
			});
			const persistedMark = (key) => persistedOnly(key) ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [" ", /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Badge, {
				color: "var(--dsw-alias-state-warn-primary)",
				bg: "var(--dsw-alias-state-warn-tertiary)",
				title: t("ri.routePersistedHint"),
				children: t("ri.routePersistedOnly")
			})] }) : null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: C.card,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						style: C.cardTop,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("h3", {
							style: C.cardTitle,
							children: [
								t("ri.routeTitle"),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Badge, {
									color: active.on ? "var(--dsw-alias-state-success-primary)" : "var(--dsw-alias-label-tertiary)",
									bg: active.on ? "var(--dsw-alias-state-success-tertiary)" : "var(--dsw-alias-bg-layer-2)",
									children: active.on ? t("ri.routeActiveOn") : t("ri.routeActiveOff")
								}),
								noRoute && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Badge, {
									color: "var(--dsw-alias-state-warn-primary)",
									bg: "var(--dsw-alias-state-warn-tertiary)",
									title: t("ri.routeNoRouteHint"),
									children: t("ri.routeSourceNoRoute")
								})
							]
						})
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						style: C.cardDesc,
						children: t("ri.routeDesc")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
						style: C.cardMeta,
						children: [
							sessionConfirmed ? t("ri.routeActiveFollow", {
								state: sourceLabel,
								route: routeLabel
							}) : t("ri.routeActive", {
								state: sourceLabel,
								route: routeLabel
							}),
							" · ",
							state.autoManageMounted ? t("ri.routeMounted") : t("ri.routeNotMounted"),
							" · ",
							t("ri.session"),
							": ",
							state.sessionId ?? "—"
						]
					}),
					providers.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						style: C.cardMeta,
						children: t("ri.routeCatalogHint")
					}),
					err && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						style: C.error,
						children: err
					}),
					providers.length === 0 && otherKeys.length > 0 && !err && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						style: C.cardMeta,
						children: t("ri.routeCatalogEmpty")
					}),
					providers.map((entry) => {
						const isOpen = openProvider[entry.provider] ?? entry.provider === active.provider;
						const entryCurrent = activeKeys.includes(entry.provider);
						return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react.default.Fragment, { children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								style: C.routeRow,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										style: {
											...C.routeName,
											fontWeight: entryCurrent ? 700 : 500
										},
										title: entry.provider,
										children: [
											entry.name || entry.provider,
											" (",
											entry.provider,
											")",
											entryCurrent && currentMark(),
											persistedMark(entry.provider)
										]
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
										type: "button",
										style: C.routeExpand,
										onClick: () => setOpenProvider((prev) => ({
											...prev,
											[entry.provider]: !isOpen
										})),
										title: t("ri.routeCatalogExpand"),
										children: [
											isOpen ? "▾" : "▸",
											" ",
											t("ri.routeCatalogModels", { n: entry.models.length })
										]
									}),
									segment(entry.provider)
								]
							}),
							isOpen && entry.models.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: {
									...C.routeRow,
									borderTop: 0,
									paddingLeft: 16
								},
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: C.routeModelEmpty,
									children: t("ri.routeCatalogNoModels")
								})
							}),
							isOpen && entry.models.map((model) => {
								const key = `${entry.provider}/${model.id}`;
								const modelCurrent = activeKeys.includes(key);
								return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									style: {
										...C.routeRow,
										borderTop: 0,
										paddingLeft: 16
									},
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										style: {
											...C.routeName,
											fontWeight: modelCurrent ? 700 : 400,
											color: "var(--dsw-alias-label-secondary)"
										},
										title: key,
										children: [
											model.name || model.id,
											" (",
											model.id,
											")",
											modelCurrent && currentMark(),
											persistedMark(key)
										]
									}), segment(key)]
								}, key);
							})
						] }, entry.provider);
					}),
					otherKeys.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						style: C.cardMeta,
						children: t("ri.routeConfigured")
					}),
					otherKeys.map((key, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: {
							...C.routeRow,
							...index === 0 ? { borderTop: 0 } : {}
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							style: C.routeName,
							title: key,
							children: [
								key,
								activeKeys.includes(key) && currentMark(),
								persistedMark(key)
							]
						}), segment(key)]
					}, key)),
					providers.length === 0 && otherKeys.length === 0 && !err && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						style: C.cardMeta,
						children: t("ri.routeEmpty")
					})
				]
			});
		}
		function ApplyTimingCard(props) {
			const { applyMode, hasPending, busy, t, onModeChange, loadMcp, ensureToken, setError, showWarn, setBusy } = props;
			const switchMode = (0, react.useCallback)(async (mode) => {
				if (mode === applyMode) return;
				const token = await ensureToken();
				const headers = { "content-type": "application/json" };
				if (token) headers["x-panel-token"] = token;
				fetch("/api/mcp-skill-panel/config", {
					method: "POST",
					headers,
					body: JSON.stringify({ applyMode: mode })
				}).then((r) => r.json()).then((b) => {
					if (!b.ok) throw new Error(b.error ?? "config update failed");
					onModeChange(mode);
					loadMcp();
				}).catch((err) => {
					setError(t("ri.toggleError", { error: err instanceof Error ? err.message : String(err) }));
				});
			}, [
				applyMode,
				ensureToken,
				onModeChange,
				loadMcp,
				setError,
				t
			]);
			const applyPending = (0, react.useCallback)(async () => {
				if (!window.confirm(t("ri.applyPendingConfirm"))) return;
				showWarn(t("ri.cacheWarn"), true);
				setBusy((prev) => ({
					...prev,
					applyMode: true
				}));
				setError(null);
				const token = await ensureToken();
				const headers = { "content-type": "application/json" };
				if (token) headers["x-panel-token"] = token;
				fetch("/api/mcp-skill-panel/mcp/applyPending", {
					method: "POST",
					headers,
					body: JSON.stringify({ confirm: true })
				}).then((r) => r.json()).then((b) => {
					if (!b.ok) throw new Error(b.error ?? "applyPending failed");
					loadMcp();
					showWarn(t("ri.appliedPending", { n: b.applied ?? 0 }), false);
				}).catch((err) => {
					setError(t("ri.toggleError", { error: err instanceof Error ? err.message : String(err) }));
				}).finally(() => setBusy((prev) => ({
					...prev,
					applyMode: false
				})));
			}, [
				ensureToken,
				loadMcp,
				showWarn,
				setError,
				setBusy,
				t
			]);
			const modeBtn = (mode) => ({
				font: "inherit",
				cursor: "pointer",
				border: "1px solid",
				borderRadius: 6,
				padding: "4px 12px",
				fontSize: 12,
				fontWeight: applyMode === mode ? 600 : 400,
				color: applyMode === mode ? "var(--dsw-alias-label-primary)" : "var(--dsw-alias-label-tertiary)",
				background: applyMode === mode ? "color-mix(in srgb, var(--dsw-alias-state-info-primary, #4a90d9) 16%, transparent)" : "transparent",
				borderColor: applyMode === mode ? "var(--dsw-alias-state-info-primary, #4a90d9)" : "var(--dsw-alias-border-l2)"
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: C.card,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: C.cardTop,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
							style: C.cardTitle,
							children: t("ri.applyTiming")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: {
								display: "flex",
								gap: 6
							},
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: modeBtn("immediate"),
								onClick: () => void switchMode("immediate"),
								children: t("ri.applyImmediate")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: modeBtn("next-session"),
								onClick: () => void switchMode("next-session"),
								children: t("ri.applyNextSession")
							})]
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						style: {
							...C.cardDesc,
							whiteSpace: "pre-line"
						},
						children: t("ri.applyModeDesc")
					}),
					applyMode === "next-session" && hasPending && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						style: {
							...C.toggle(true),
							...busy ? C.toggleDisabled : {},
							alignSelf: "flex-start",
							marginTop: 4
						},
						disabled: busy,
						onClick: () => void applyPending(),
						children: busy ? t("ri.pending") : t("ri.applyPendingBtn")
					})
				]
			});
		}
		/** 进程级随机令牌的模块级缓存（工具级禁用端点用；令牌全程不变，复用免重复请求）。 */
		let toolTokenPromise = null;
		function ensureToolToken() {
			if (!toolTokenPromise) toolTokenPromise = fetch("/api/mcp-skill-panel/token").then((r) => r.json()).then((b) => b && typeof b.token === "string" ? b.token : null).catch(() => null);
			return toolTokenPromise;
		}
		/** 带令牌的写端点 POST（工具预算等面板配置共用；无 x-panel-token 会被 401）。 */
		async function panelPost(path, body) {
			const token = await ensureToolToken();
			const headers = { "content-type": "application/json" };
			if (token) headers["x-panel-token"] = token;
			const parsed = await (await fetch(path, {
				method: "POST",
				headers,
				body: JSON.stringify(body)
			})).json();
			if (!parsed.ok) throw new Error(parsed.error ?? `${path} failed`);
			return parsed;
		}
		/**
		* 工具预算红线卡（provider 的单请求工具上限，如 grok 约 350）。
		*
		* 口径纪律（F2）：比较与展示用的是**同一个字段** `toolsAllEnabled`，并把它取自
		* 请求面还是注册表回退显式写在卡片上（`toolsAllSource`）—— 不得把注册表口径
		* 说成请求面真值。
		*/
		function BudgetCard(props) {
			const { state, t, loadMcp } = props;
			const [draft, setDraft] = (0, react.useState)(state.toolBudget === null ? "" : String(state.toolBudget));
			const [busy, setBusy] = (0, react.useState)(false);
			const [err, setErr] = (0, react.useState)(null);
			const over = state.toolBudget !== null && state.toolsAllEnabled > state.toolBudget;
			const save = (0, react.useCallback)(async (value) => {
				setBusy(true);
				setErr(null);
				try {
					await panelPost("/api/mcp-skill-panel/config", { toolBudget: value });
					loadMcp();
				} catch (error) {
					setErr(error instanceof Error ? error.message : String(error));
				} finally {
					setBusy(false);
				}
			}, [loadMcp]);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: C.card,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: C.cardTop,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("h3", {
							style: C.cardTitle,
							children: [t("ri.budgetLabel"), state.toolBudget !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Badge, {
								color: over ? "var(--dsw-alias-state-error-primary)" : "var(--dsw-alias-state-success-primary)",
								bg: over ? "var(--dsw-alias-state-error-secondary)" : "var(--dsw-alias-state-success-tertiary)",
								children: over ? t("ri.budgetOver", {
									used: state.toolsAllEnabled,
									budget: state.toolBudget
								}) : t("ri.budgetOk", {
									used: state.toolsAllEnabled,
									budget: state.toolBudget
								})
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: {
								display: "flex",
								gap: 6,
								alignItems: "center"
							},
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									style: C.budgetInput,
									inputMode: "numeric",
									placeholder: "350",
									value: draft,
									onChange: (event) => setDraft(event.target.value)
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									style: C.smallBtn(busy),
									disabled: busy,
									onClick: () => {
										const text = draft.trim();
										const parsed = Number(text);
										if (!/^\d+$/.test(text) || !Number.isFinite(parsed) || parsed <= 0) {
											setErr(t("ri.budgetInvalid"));
											return;
										}
										save(parsed);
									},
									children: t("ri.budgetSet")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									style: C.smallBtn(busy),
									disabled: busy,
									onClick: () => {
										setDraft("");
										save(null);
									},
									children: t("ri.budgetClear")
								})
							]
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						style: C.cardDesc,
						children: t("ri.budgetHint")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						style: C.cardMeta,
						children: state.toolsAllSource === "request" ? t("ri.budgetSourceRequest") : t("ri.budgetSourceRegistry")
					}),
					err && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						style: C.error,
						children: err
					})
				]
			});
		}
		function McpPanel(props) {
			const { state, t, busy, onToggle, statusOf, applyMode, loadMcp, session } = props;
			const [expanded, setExpanded] = (0, react.useState)({});
			const [toolBusy, setToolBusy] = (0, react.useState)({});
			const [toolErr, setToolErr] = (0, react.useState)(null);
			const [toolFilter, setToolFilter] = (0, react.useState)({});
			const [bulkBusy, setBulkBusy] = (0, react.useState)({});
			const [toolNote, setToolNote] = (0, react.useState)(null);
			const [cfgRow, setCfgRow] = (0, react.useState)(null);
			const [serverFilter, setServerFilter] = (0, react.useState)("");
			state.toolBudget !== null && (state.toolsAllEnabled, state.toolBudget);
			/**
			* 批量启停（`POST /mcp/toolBulk`）。
			*
			* 发参纪律 —— 后端 `resolveToolBulkTargets` 是三态契约：
			* - **省略** `toolNames` = 该 server 的全部工具（唯一的「全部」写法）；
			* - 显式数组 = 精确集合；`[]` 是合法空操作（不写盘、changed=0、仍 200）；
			* - 非数组 / 非空却一条都不匹配 = 400。
			*
			* 所以这里**永远**传显式全名数组，绝不让字段缺失：调用方算错名单的最坏后果是
			* 「一条都没动」，而不是「整个 server 被全量误禁并写盘」。
			*/
			const toolBulk = (0, react.useCallback)(async (serverName, disabled, toolNames) => {
				setBulkBusy((prev) => ({
					...prev,
					[serverName]: true
				}));
				setToolErr(null);
				setToolNote(null);
				try {
					const body = await panelPost("/api/mcp-skill-panel/mcp/toolBulk", {
						serverName,
						disabled,
						toolNames,
						...sessionField(session)
					});
					const changed = body.changed ?? 0;
					const ignored = body.ignoredToolNames ?? [];
					setToolNote(ignored.length > 0 ? `${t("ri.toolBulkDone", { n: changed })} ${t("ri.toolBulkIgnored", { n: ignored.length })}` : t("ri.toolBulkDone", { n: changed }));
					loadMcp();
				} catch (err) {
					setToolErr(err instanceof Error ? err.message : String(err));
					loadMcp();
				} finally {
					setBulkBusy((prev) => ({
						...prev,
						[serverName]: false
					}));
				}
			}, [
				loadMcp,
				t,
				session
			]);
			const toolToggle = (0, react.useCallback)(async (row, tool) => {
				const key = `${row.entryId}:${tool.name}`;
				setToolBusy((prev) => ({
					...prev,
					[key]: true
				}));
				setToolErr(null);
				const token = await ensureToolToken();
				const headers = { "content-type": "application/json" };
				if (token) headers["x-panel-token"] = token;
				fetch("/api/mcp-skill-panel/mcp/toolToggle", {
					method: "POST",
					headers,
					body: JSON.stringify({
						serverName: row.serverName,
						toolName: tool.name,
						disabled: !tool.disabled
					})
				}).then((res) => res.json()).then((body) => {
					if (!body.ok) throw new Error(body.error ?? "tool toggle failed");
					loadMcp();
				}).catch((err) => {
					setToolErr(err instanceof Error ? err.message : String(err));
					loadMcp();
				}).finally(() => setToolBusy((prev) => ({
					...prev,
					[key]: false
				})));
			}, []);
			const needle = serverFilter.trim().toLowerCase();
			const visibleRows = needle.length === 0 ? state.mcp : state.mcp.filter((row) => row.serverName.toLowerCase().includes(needle) || (row.transport ?? "").toLowerCase().includes(needle) || (row.toolList ?? []).some((tool) => tool.name.toLowerCase().includes(needle)));
			const viaMiddle = state.autoManageActive.on && state.autoManageMounted;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				toolErr && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "ri-alert ri-alert--severe",
					role: "alert",
					children: toolErr
				}),
				toolNote && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					role: "status",
					style: {
						margin: 0,
						fontSize: 11.5,
						color: "var(--dsw-alias-label-secondary)"
					},
					children: toolNote
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "ri-sectionHead",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("h3", {
						className: "ri-sectionTitle",
						children: [t("ri.v2.serversTitle"), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "ri-count",
							children: state.mcp.length
						})]
					}), state.mcp.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						className: "ri-search",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
							viewBox: "0 0 24 24",
							fill: "none",
							stroke: "currentColor",
							strokeWidth: "2",
							"aria-hidden": "true",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
								cx: "11",
								cy: "11",
								r: "7"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m20 20-3.2-3.2" })]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							type: "search",
							value: serverFilter,
							onChange: (event) => setServerFilter(event.target.value),
							placeholder: t("ri.v2.searchPlaceholder"),
							"aria-label": t("ri.v2.searchPlaceholder")
						})]
					})]
				}),
				state.mcp.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "ri-emptyState",
					children: t("ri.empty")
				}) : visibleRows.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "ri-emptyState",
					children: t("ri.v2.noMatch")
				}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "ri-serverGrid",
					children: visibleRows.map((row) => {
						const rv = runtimeView(row, t);
						const isOpen = Boolean(expanded[row.entryId]);
						const toolList = row.toolList ?? [];
						const filterText = toolFilter[row.entryId] ?? "";
						const filterNeedle = filterText.trim().toLowerCase();
						const filtered = filterNeedle.length > 0;
						const visibleTools = filtered ? toolList.filter((tool) => tool.name.toLowerCase().includes(filterNeedle) || tool.description.toLowerCase().includes(filterNeedle)) : toolList;
						const isBulkBusy = Boolean(bulkBusy[row.serverName]);
						const allToolNames = toolList.map((tool) => tool.name);
						const filteredToolNames = visibleTools.map((tool) => tool.name);
						const liveCount = row.runtimeState === void 0 ? row.tools : row.runtimeState === "connected" ? row.runtimeToolCount ?? 0 : null;
						const monogram = row.serverName.split(/[-_]/)[0].slice(0, 2).toUpperCase();
						return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("article", {
							className: "ri-server",
							"data-open": isOpen ? "true" : "false",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
								type: "button",
								className: "ri-serverTop",
								"aria-expanded": isOpen,
								"aria-controls": "ri-server-" + row.entryId,
								onClick: () => setExpanded((prev) => ({
									...prev,
									[row.entryId]: !prev[row.entryId]
								})),
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "ri-avatar" + (row.transport === "streamable-http" ? " ri-avatar--http" : ""),
										"aria-hidden": "true",
										children: monogram
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										className: "ri-serverMain",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
											className: "ri-serverTitleRow",
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: "ri-serverName",
													children: row.serverName
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
													className: "ri-pill ri-pill--" + rv.tone,
													title: rv.title,
													children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("i", {}), rv.label]
												}),
												viaMiddle && row.runtimeState === "connected" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: "ri-pill ri-pill--blue",
													children: t("ri.v2.viaMiddle")
												}),
												row.workspace && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
													className: "ri-pill",
													children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("i", {}), t("ri.projectBadge")]
												})
											]
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
											className: "ri-serverMeta",
											children: [liveCount !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("b", { children: t("ri.v2.toolsCount", { n: liveCount }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "ri-sep",
												children: "·"
											})] }), row.transport && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: row.transport }), row.workspace && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: "ri-sep",
												children: "·"
											}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: row.workspace })] })] })]
										})]
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "ri-chevron",
										"aria-hidden": "true",
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
											viewBox: "0 0 24 24",
											fill: "none",
											stroke: "currentColor",
											strokeWidth: "2",
											children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "m6 9 6 6 6-6" })
										})
									})
								]
							}), isOpen && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "ri-serverBody",
								id: "ri-server-" + row.entryId,
								children: [
									row.runtimeError && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: "ri-alert ri-alert--severe",
										role: "status",
										children: row.runtimeError
									}),
									toolList.length > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										style: C.toolBar,
										className: "ri-toolBar",
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
												className: "ri-filterInput",
												placeholder: t("ri.toolFilter"),
												value: filterText,
												onChange: (event) => setToolFilter((prev) => ({
													...prev,
													[row.entryId]: event.target.value
												}))
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: "ri-miniBtn",
												disabled: isBulkBusy,
												onClick: () => void toolBulk(row.serverName, true, allToolNames),
												children: t("ri.toolBulkDisableAll")
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: "ri-miniBtn",
												disabled: isBulkBusy,
												onClick: () => void toolBulk(row.serverName, false, allToolNames),
												children: t("ri.toolBulkEnableAll")
											}),
											filtered && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: "ri-miniBtn",
												disabled: isBulkBusy || filteredToolNames.length === 0,
												onClick: () => void toolBulk(row.serverName, true, filteredToolNames),
												children: t("ri.toolBulkDisableFiltered", { n: filteredToolNames.length })
											}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: "ri-miniBtn",
												disabled: isBulkBusy || filteredToolNames.length === 0,
												onClick: () => void toolBulk(row.serverName, false, filteredToolNames),
												children: t("ri.toolBulkEnableFiltered", { n: filteredToolNames.length })
											})] })
										]
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										style: C.toolList,
										className: "ri-toolList",
										children: [visibleTools.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
											style: {
												padding: "10px 0",
												fontSize: 11.5,
												color: "var(--dsw-alias-label-tertiary)"
											},
											children: t("ri.toolNoMatch")
										}), visibleTools.map((tool) => {
											const tBusy = toolBusy[row.entryId + ":" + tool.name];
											return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
												className: "ri-toolRow",
												style: C.toolRow,
												children: [
													/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
														type: "button",
														className: "ri-toolBtn",
														"data-disabled": tool.disabled ? "true" : "false",
														disabled: tBusy,
														onClick: () => void toolToggle(row, tool),
														children: tBusy ? t("ri.pending") : tool.disabled ? t("ri.enable") : t("ri.disable")
													}),
													/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
														className: "ri-toolName",
														style: C.toolName,
														children: tool.name.replace(/^mcp__[^_]+__/, "")
													}),
													/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
														className: "ri-toolDesc",
														style: C.toolDesc,
														children: tool.description || "—"
													})
												]
											}, tool.name);
										})]
									})] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										style: {
											fontSize: 11.5,
											color: "var(--dsw-alias-label-tertiary)"
										},
										children: rv.label === t("ri.v2.connectedNoTools") ? t("ri.v2.noToolsExposed") : ""
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: "ri-toolFoot",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: "ri-toolCountNote",
											children: toolList.length > 0 && (row.runtimeState === void 0 || row.runtimeState === "connected") ? t("ri.v2.toolsAvailable", {
												enabled: row.toolsEnabled,
												total: toolList.length
											}) : ""
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
											type: "button",
											className: "ri-textBtn",
											onClick: () => setCfgRow(row),
											children: [
												t("ri.moreConfig"),
												" ",
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													"aria-hidden": "true",
													children: "→"
												})
											]
										})]
									})
								]
							})]
						}, row.entryId);
					})
				}),
				cfgRow && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RowConfigModal, {
					t,
					row: cfgRow,
					applyMode,
					onClose: () => setCfgRow(null),
					onSaved: () => {
						loadMcp();
					}
				})
			] });
		}
		/**
		* 0.6.0「更多配置」抽屉：编辑某个 MCP 行的挂载配置。
		*
		* 形态取三种字段的**字符串编辑**（args 每行一项、env/headers 每行 k=v），
		* 与后端 white-list（preset.EDITABLE_CONFIG_KEYS）一一对应：
		* cwd 缺失是 codegraph 类 MCP"零工具"的典型根因，所以 cwd 单独给一行显眼位置。
		*
		* 保存语义由后端三段式决定：热应用（即时生效）+ 意图落盘（重启不丢）+ 启动物化。
		*/
		function RowConfigModal(props) {
			const { t, row, applyMode, onClose, onSaved } = props;
			const [loading, setLoading] = (0, react.useState)(true);
			const [saving, setSaving] = (0, react.useState)(false);
			const [err, setErr] = (0, react.useState)(null);
			const [note, setNote] = (0, react.useState)(null);
			const [transport, setTransport] = (0, react.useState)("stdio");
			const [command, setCommand] = (0, react.useState)("");
			const [argsText, setArgsText] = (0, react.useState)("");
			const [cwd, setCwd] = (0, react.useState)("");
			const [envText, setEnvText] = (0, react.useState)("");
			const [url, setUrl] = (0, react.useState)("");
			const [headersText, setHeadersText] = (0, react.useState)("");
			const [timeoutMs, setTimeoutMs] = (0, react.useState)("");
			const [failOnStartup, setFailOnStartup] = (0, react.useState)("");
			const [liveMissingCwd, setLiveMissingCwd] = (0, react.useState)(false);
			const authHeaders = (0, react.useCallback)(async () => {
				const h = { "content-type": "application/json" };
				const token = await ensureToolToken();
				if (token) h["x-panel-token"] = token;
				return h;
			}, []);
			const applyConfig = (0, react.useCallback)((config, intent) => {
				const str = (v) => v === void 0 || v === null ? "" : String(v);
				setTransport(str(config.transport) || "stdio");
				setCommand(str(config.command));
				setArgsText(Array.isArray(config.args) ? config.args.map(str).join("\n") : "");
				setCwd(str(config.cwd));
				setUrl(str(config.url));
				const mapText = (v) => v && typeof v === "object" && !Array.isArray(v) ? Object.entries(v).map(([k, val]) => `${k}=${str(val)}`).join("\n") : "";
				setEnvText(mapText(config.env));
				setHeadersText(mapText(config.headers));
				setTimeoutMs(config.toolCallTimeoutMs === void 0 ? "" : str(config.toolCallTimeoutMs));
				setFailOnStartup(config.failOnStartupError === void 0 ? "" : String(config.failOnStartupError));
				const missing = (config.cwd === void 0 || str(config.cwd) === "") && (str(config.transport) === "stdio" || config.command !== void 0);
				setLiveMissingCwd(missing);
			}, []);
			(0, react.useEffect)(() => {
				let cancelled = false;
				(async () => {
					try {
						const headers = await authHeaders();
						const body = await (await fetch(`/api/mcp-skill-panel/mcp/rowConfig?server=${encodeURIComponent(row.serverName)}`, { headers })).json();
						if (!body.ok) throw new Error(body.error ?? "load failed");
						if (cancelled) return;
						applyConfig(body.config ?? {});
					} catch (e) {
						if (!cancelled) setErr(e instanceof Error ? e.message : String(e));
					} finally {
						if (!cancelled) setLoading(false);
					}
				})();
				return () => {
					cancelled = true;
				};
			}, [
				row.serverName,
				authHeaders,
				applyConfig
			]);
			const parseMap = (text, label) => {
				const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
				if (lines.length === 0) return void 0;
				const out = {};
				for (const line of lines) {
					const at = line.indexOf("=");
					if (at <= 0) throw new Error(`${label} 的每一行需为 key=value：${line}`);
					out[line.slice(0, at).trim()] = line.slice(at + 1).trim();
				}
				return out;
			};
			const save = async () => {
				setSaving(true);
				setErr(null);
				setNote(null);
				try {
					const set = { transport };
					const unset = [];
					if (transport === "stdio") {
						set.command = command.trim();
						set.args = argsText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
						if (cwd.trim()) set.cwd = cwd.trim();
						else unset.push("cwd");
						unset.push("url", "headers");
					} else {
						set.url = url.trim();
						const h = parseMap(headersText, "headers");
						if (h) set.headers = h;
						else unset.push("headers");
						unset.push("command", "args", "cwd");
					}
					const env = parseMap(envText, "env");
					if (env) set.env = env;
					else unset.push("env");
					if (timeoutMs.trim()) {
						const n = Number(timeoutMs.trim());
						if (!Number.isFinite(n) || n <= 0) throw new Error("toolCallTimeoutMs 必须是正数");
						set.toolCallTimeoutMs = n;
					} else unset.push("toolCallTimeoutMs");
					if (failOnStartup === "true" || failOnStartup === "false") set.failOnStartupError = failOnStartup === "true";
					else unset.push("failOnStartupError");
					const headers = await authHeaders();
					const body = await (await fetch("/api/mcp-skill-panel/mcp/rowConfig", {
						method: "POST",
						headers,
						body: JSON.stringify({
							server: row.serverName,
							set,
							unset
						})
					})).json();
					if (!body.ok) throw new Error(body.error ?? "save failed");
					const applied = body.applied;
					if (applied && !applied.ok) setNote(t("ri.cfgSavedRestart", { err: applied.error ?? "—" }));
					else setNote(t("ri.cfgSavedLive"));
					onSaved();
				} catch (e) {
					setErr(e instanceof Error ? e.message : String(e));
				} finally {
					setSaving(false);
				}
			};
			const field = (label, value, onChange, placeholder) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
				style: C.cfgField,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					style: C.cfgLabel,
					children: label
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
					style: C.cfgInput,
					value,
					placeholder,
					onChange: (e) => onChange(e.target.value)
				})]
			});
			const area = (label, value, onChange, placeholder) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
				style: C.cfgField,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					style: C.cfgLabel,
					children: label
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
					style: C.cfgArea,
					value,
					placeholder,
					rows: 3,
					onChange: (e) => onChange(e.target.value)
				})]
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: C.modalMask,
				role: "dialog",
				"aria-modal": "true",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: C.modal,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: C.cardTop,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("h3", {
								style: C.cardTitle,
								children: [
									t("ri.cfgTitle"),
									" · ",
									row.serverName
								]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								style: C.toolToggleBtn,
								onClick: onClose,
								children: t("ri.cfgClose")
							})]
						}),
						loading && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: C.empty,
							children: t("ri.loading")
						}),
						err && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: C.error,
							children: err
						}),
						note && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							style: C.hint,
							children: note
						}),
						!loading && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
							liveMissingCwd && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: C.hint,
								children: t("ri.cfgMissingCwdHint")
							}),
							applyMode === "next-session" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: C.hint,
								children: t("ri.cfgNextSessionHint")
							}),
							field(t("ri.cfgTransport"), transport, (v) => setTransport(v.trim()), "stdio"),
							transport === "stdio" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
								field(t("ri.cfgCommand"), command, setCommand, "codegraph"),
								area(t("ri.cfgArgs"), argsText, setArgsText, "serve\n--mcp"),
								field(t("ri.cfgCwd"), cwd, setCwd, "D:\\path\\to\\project")
							] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [field(t("ri.cfgUrl"), url, setUrl, "http://127.0.0.1:12306/mcp"), area(t("ri.cfgHeaders"), headersText, setHeadersText, "Authorization=Bearer …")] }),
							area(t("ri.cfgEnv"), envText, setEnvText, "API_KEY=…"),
							field(t("ri.cfgTimeout"), timeoutMs, setTimeoutMs, "60000"),
							field(t("ri.cfgFailOnStartup"), failOnStartup, setFailOnStartup, "true | false"),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								style: C.cardTop,
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									style: {
										...C.toggle(false),
										...saving ? C.toggleDisabled : {}
									},
									disabled: saving,
									onClick: () => void save(),
									children: saving ? t("ri.pending") : t("ri.cfgSave")
								})
							})
						] })
					]
				})
			});
		}
		function SkillPanel(props) {
			const { state, t, busy, onToggle } = props;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: C.stats,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: C.stat,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: C.statValue,
							children: state.skillsTotal
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: C.statLabel,
							children: t("ri.statSkills", { n: state.skillsTotal })
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: C.stat,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: C.statValue,
							children: state.skillsModelVisible
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: C.statLabel,
							children: t("ri.statSkillsVisible", { n: state.skillsModelVisible })
						})]
					})]
				}),
				state.skills.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					style: C.empty,
					children: t("ri.empty")
				}),
				state.skills.map((row) => {
					const isBusy = busy[`skill:${row.name}`];
					const visible = row.modelInvocable;
					return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: C.card,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								style: C.cardTop,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("h3", {
									style: C.cardTitle,
									children: [row.name, /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Badge, {
										color: visible ? "var(--dsw-alias-state-success-primary)" : "var(--dsw-alias-label-tertiary)",
										bg: visible ? "var(--dsw-alias-state-success-tertiary)" : "var(--dsw-alias-fill-l2, var(--dsw-alias-bg-layer-2))",
										children: visible ? t("ri.modelVisible") : t("ri.modelHidden")
									})]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									style: {
										...C.toggle(visible),
										...isBusy ? C.toggleDisabled : {}
									},
									disabled: isBusy,
									onClick: () => onToggle(row),
									children: isBusy ? t("ri.pending") : visible ? t("ri.disable") : t("ri.enable")
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								style: C.cardDesc,
								children: row.description
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								style: C.cardMeta,
								children: [t("ri.skillSource", { source: row.source }), row.userInvocable ? ` · ${t("ri.userVisible")}` : ""]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								style: C.hint,
								children: visible ? t("ri.skillToggleOffHint") : t("ri.skillToggleOnHint")
							})
						]
					}, row.name);
				})
			] });
		}
		//#endregion
		//#region src/client/locales.ts
		/** 双语字典：zh/en 真双语（不互为别名），语言跟随 DSH 界面设置。 */
		const NS = "runtime-inventory";
		const en = {
			"ri.nav": "MCP & Skill Manager",
			"ri.mcpTab": "MCP Servers",
			"ri.skillTab": "Skills",
			"ri.refresh": "Refresh",
			"ri.loading": "Loading…",
			"ri.empty": "No data yet.",
			"ri.session": "Session",
			"ri.preset": "Preset",
			"ri.cwd": "Workspace",
			"ri.statMcpServers": "{n} servers",
			"ri.statMcpDisabled": "{n} disabled",
			"ri.statMcpToolsEffective": "{enabled} / {total} MCP tools enabled (mounted servers only)",
			"ri.statMcpTokensEffective": "~{enabled}k / ~{total}k tokens",
			"ri.statToolsAll": "{n} tools total",
			"ri.toolEnabledCaliber": "Tools enabled at the tool level (disabled tools are dropped when the prompt is assembled). Server-level hiding and workspace filtering are not counted.",
			"ri.budgetLabel": "Tool budget",
			"ri.budgetOver": "{used} / {budget} tools — over budget",
			"ri.budgetOk": "{used} / {budget} tools",
			"ri.budgetSet": "Set",
			"ri.budgetClear": "Clear",
			"ri.budgetInvalid": "Enter a positive whole number (e.g. 350). Nothing was changed — use \"Clear\" to remove the budget.",
			"ri.budgetHint": "Some providers cap the number of tools per request (grok: ~350 — verify with your provider). Counts every tool in the request, not just MCP ones.",
			"ri.budgetSourceRequest": "Counted from the assembled tool list of this session’s last logged request (real value, one turn behind).",
			"ri.budgetSourceRegistry": "No request logged yet — falling back to the tool registry, which does not subtract server-level hiding. Treat it as an estimate.",
			"ri.statSkills": "{n} skills",
			"ri.statSkillsVisible": "{n} model-visible",
			"ri.statusActive": "Active",
			"ri.statusDisabled": "Disabled",
			"ri.statusIdle": "No tools",
			"ri.statusFailed": "Failed",
			"ri.statusUnregistered": "Not registered",
			"ri.statusUnregisteredHint": "The row is enabled and running but has registered 0 tools — the subprocess likely failed to start or is idling (e.g. a missing project index). Tools still listed below come from the cached catalog; dsh_mcp_call will retry once before failing.",
			"ri.toolsCount": "{n} tools",
			"ri.tokensCount": "~{n}k tokens",
			"ri.transport": "transport",
			"ri.disable": "Disable",
			"ri.enable": "Enable",
			"ri.pending": "Working…",
			"ri.addMcp": "Add MCP",
			"ri.addMcpPasteHint": "Paste mcpServers JSON from another harness (e.g. Claude Code .mcp.json), then preview and confirm.",
			"ri.addMcpTarget": "Target",
			"ri.addMcpTargetGlobal": "Global",
			"ri.addMcpTargetProject": "Project",
			"ri.addMcpNoWorkspace": "No session workspace — cannot add project MCP.",
			"ri.addMcpPreview": "Preview",
			"ri.addMcpPreviewNames": "Parsed",
			"ri.addMcpConfirm": "Add",
			"ri.addMcpCancel": "Close",
			"ri.addMcpError": "Failed: {error}",
			"ri.projectBadge": "Project",
			"ri.addSkill": "Create Skill",
			"ri.addSkillDropTitle": "Upload a SKILL.md to autofill",
			"ri.addSkillDropDesc": "Select or drag a single .md file here; its YAML frontmatter fills the name and description, the rest becomes the body.",
			"ri.addSkillName": "Skill name",
			"ri.addSkillNamePh": "A short, recognizable name (e.g. codemap)",
			"ri.addSkillNameInvalid": "Name must be kebab-case (lowercase letters, digits, hyphens).",
			"ri.addSkillDesc": "Description",
			"ri.addSkillDescPh": "When should this skill be used? e.g. When the user asks about project structure or file relationships",
			"ri.addSkillBody": "Instructions",
			"ri.addSkillBodyPh": "Define how the model behaves when this skill activates. e.g.\n# codemap\n## Commands\n## When to Use\n## Output Interpretation\n## Examples",
			"ri.addSkillConfirm": "Create",
			"ri.addSkillCancel": "Cancel",
			"ri.addSkillError": "Failed: {error}",
			"ri.toolListShow": "Tools",
			"ri.toolListHide": "Tools",
			"ri.moreConfig": "More config…",
			"ri.cfgTitle": "Mount config",
			"ri.cfgClose": "Close",
			"ri.cfgSave": "Save & apply",
			"ri.cfgTransport": "transport (stdio | streamable-http)",
			"ri.cfgCommand": "command (required for stdio)",
			"ri.cfgArgs": "args (one per line)",
			"ri.cfgCwd": "cwd (working directory of the child process)",
			"ri.cfgUrl": "url (required for streamable-http)",
			"ri.cfgHeaders": "headers (key=value per line)",
			"ri.cfgEnv": "env (key=value per line)",
			"ri.cfgTimeout": "toolCallTimeoutMs",
			"ri.cfgFailOnStartup": "failOnStartupError (true | false)",
			"ri.cfgSavedLive": "Saved. Applied live — the server restarted with the new config.",
			"ri.cfgSavedRestart": "Intent saved, but live apply failed: {err}. It will be materialized into the preset on next restart.",
			"ri.cfgNextSessionHint": "Apply mode is \"next session\": live apply still runs now; the preset file is written at startup.",
			"ri.cfgMissingCwdHint": "No cwd set. MCP servers that resolve their project from the working directory (e.g. codegraph) will register zero tools until cwd points at the project root.",
			"ri.skillSource": "source: {source}",
			"ri.modelVisible": "Model",
			"ri.modelHidden": "Hidden",
			"ri.modelViaMiddleLayer": "Middle layer",
			"ri.modelViaMiddleLayerHint": "Not directly visible to the model this turn: the middle layer hides every MCP server (hide scope = all) for models the middle layer is active on, so these tools are dropped from the assembled tool list and reached via dsh_mcp_search / dsh_mcp_call instead. The server itself keeps running.",
			"ri.userVisible": "User",
			"ri.toggleOffHint": "Release context: tools disappear immediately.",
			"ri.toggleOnHint": "Restore tools without restart.",
			"ri.toggleError": "Toggle failed: {error}",
			"ri.skillToggleOffHint": "Remove this skill from the model catalog.",
			"ri.skillToggleOnHint": "Make this skill model-visible again.",
			"ri.cacheWarn": "Toggling mid-session invalidates this session's prompt cache: the next request is billed at miss rate (~5-12.5× hit). Prefer toggling at a session boundary.",
			"ri.cacheWarnDismiss": "Dismiss",
			"ri.applyTiming": "Apply timing",
			"ri.applyImmediate": "Immediate",
			"ri.applyNextSession": "Next session",
			"ri.applyModeDesc": "How manual toggles differ from on-demand middle-layer calls:\n· Immediate (default): a manual toggle changes the model-visible tools on the very next turn, invalidating this session's prefix cache from that turn onward — billed at miss rate (~5-12.5× hit). Use when you need to release/restore context right away.\n· Next session: a manual toggle only records intent; the current session keeps its toolset unchanged for all remaining turns (zero cache invalidation, zero extra cost) and applies at the next new session (before its first request) or after a DSH restart. Note: the current session will NOT release context just because you turned an MCP off (use \"Apply pending\" to force it).\n· Both modes: on-demand calls to disabled MCPs via the AI middle layer (dsh_mcp_search / dsh_mcp_call) always work — they temporarily enable and call outside the model request and never change your per-turn prefix, so they never cause a cache miss. Only manual toggles change the prefix.",
			"ri.applyPendingBtn": "Apply pending now",
			"ri.applyDeferredHint": "Intent recorded; it takes effect at the next new session or after a DSH restart.",
			"ri.pendingBadge": "Pending",
			"ri.aiOwnedBadge": "AI (temp)",
			"ri.aiOwnedHint": "Temporarily enabled by the model via dsh_mcp_call (AI middle layer). Stays invisible to the model and is auto-disabled after ~30s idle — unlike you opening it yourself: no cache cost, no permanent tool prefix.",
			"ri.applyPendingConfirm": "Apply pending changes now? This makes the tool prefix change on the very next turn — this session loses its prefix cache (KV-Cache 100% miss, ~5-12.5× hit rate) at that turn. Continue?",
			"ri.appliedPending": "Applied {n} pending change(s).",
			"ri.autoManageTitle": "AI Middle Layer",
			"ri.autoManageOn": "On",
			"ri.autoManageOff": "Off",
			"ri.autoManageDescOn": "Disabled MCP servers stay hidden from the model and are used on demand via dsh_mcp_search / dsh_mcp_call (keep-alive enable + idle reaping). Servers you enabled stay directly visible (e.g. memory for recall, filesystem for IO); AI-temporarily-enabled servers never pollute context. Manually enabled servers are never auto-disabled.",
			"ri.autoManageDescOff": "Off: tools of enabled MCP servers are directly visible to the model (classic mode).",
			"ri.hidesLabel": "Middle layer hides",
			"ri.hidesDisabled": "Disabled servers only",
			"ri.hidesAll": "All MCP servers",
			"ri.hidesDescDisabled": "Only the servers you switched off go behind the middle layer. Servers you left enabled stay fully visible to the model — a single 450-tool server can blow past a provider tool cap on its own.",
			"ri.hidesDescAll": "Every MCP server is hidden from models where the middle layer is active, including the ones you enabled, and is reached via dsh_mcp_search / dsh_mcp_call instead. Servers keep running, so a model whose route has the middle layer off still sees all their tools directly.",
			"ri.routeTitle": "Per-model override",
			"ri.routeDesc": "Decide the middle layer per model route. Lookup order: provider/model → provider → master switch. An override set to \"Force on\" also mounts the middle layer while the master switch is off.",
			"ri.routeInherit": "Follow master",
			"ri.routeOn": "Force on",
			"ri.routeOff": "Force off",
			"ri.routeCurrent": "resolved route",
			"ri.routeActive": "Session bound to this panel: {state} · {route}",
			"ri.routeActiveFollow": "Following current session: {state} · {route}",
			"ri.routeActiveOn": "middle layer ON",
			"ri.routeActiveOff": "middle layer OFF",
			"ri.routeSourceModel": "by model rule",
			"ri.routeSourceProvider": "by provider rule",
			"ri.routeSourceMaster": "by master switch",
			"ri.routeSourceNoRoute": "model unknown — master switch only",
			"ri.routeUnknown": "unknown model",
			"ri.routeNoRouteHint": "No session model was resolved for this view (diagnostic assembly or a missing route service), so only the master switch is evaluated — per-model overrides cannot take effect here. This is not \"the override did nothing\": the route itself is unknown.",
			"ri.routeMounted": "Middle layer mounted (control tools available to models allowed by the table).",
			"ri.routeNotMounted": "Middle layer not mounted.",
			"ri.routePersistedOnly": "saved, not in effect",
			"ri.routePersistedHint": "This override is persisted in state.json but is not in effect: the middle layer failed to mount this time, so the runtime table (what the gate actually reads) was cleared while your intent was kept. You can delete or re-set it here. It is retried on the next start.",
			"ri.routeEmpty": "No route to show yet (no session model and no override).",
			"ri.routeCatalogHint": "The catalog below comes from the host llm service: you can preset a rule for any provider or model without switching to it first.",
			"ri.routeCatalogEmpty": "The host llm service reported no providers (a reduced setup has no llm directory). Configured keys are still listed below.",
			"ri.routeCatalogModels": "{n} models",
			"ri.routeCatalogExpand": "Expand / collapse this provider’s models",
			"ri.routeCatalogNoModels": "This provider reported no models.",
			"ri.routeCatalogFailed": "Provider catalog unavailable: {error} — showing configured keys only.",
			"ri.routeCatalogMissingEndpoint": "endpoint not registered (restart DSH after updating the plugin)",
			"ri.routeConfigured": "Other keys (configured or resolved route)",
			"ri.toolFilter": "Filter tools…",
			"ri.toolBulkDisableAll": "Disable all",
			"ri.toolBulkEnableAll": "Enable all",
			"ri.toolBulkDisableFiltered": "Disable {n} filtered",
			"ri.toolBulkEnableFiltered": "Enable {n} filtered",
			"ri.toolBulkDone": "{n} tool(s) changed.",
			"ri.toolBulkIgnored": "{n} name(s) not recognized (the catalog may have changed).",
			"ri.toolEnabledOf": "{enabled} of {total} tools enabled",
			"ri.v2.live": "Managed · live",
			"ri.v2.mRuntime": "Runtime",
			"ri.v2.mRuntimeHint": "official manager",
			"ri.v2.mTools": "Available tools",
			"ri.v2.mToolsHint": "over {servers} servers",
			"ri.v2.mExposure": "Model exposure",
			"ri.v2.mProgressive": "Progressive",
			"ri.v2.mDirect": "Direct",
			"ri.v2.mProgressiveHint": "search → dispatch",
			"ri.v2.mDirectHint": "native tool declarations",
			"ri.v2.mDeclared": "Direct MCP declarations",
			"ri.v2.mDeclaredValue": "2",
			"ri.v2.mDeclaredHint": "search + call only",
			"ri.v2.autoOnDesc": "MCP tools stay out of the model tool list. The model discovers them with dsh_mcp_search and calls them on demand through dsh_mcp_call. Servers stay resident, so the tool surface does not change between calls.",
			"ri.v2.autoOffDesc": "MCP tools are exposed to the model as native tool declarations.",
			"ri.v2.hidesDisabledDesc": "Hide only servers marked disabled in configuration. Other servers stay directly visible when the middle layer is active.",
			"ri.v2.hidesAllDesc": "All connected MCP servers remain available to dsh_mcp_call, but never enter the model tool declarations for routes using the middle layer.",
			"ri.v2.serversTitle": "MCP servers",
			"ri.v2.searchPlaceholder": "Filter servers…",
			"ri.v2.noMatch": "No MCP server matches this filter.",
			"ri.v2.connected": "Connected",
			"ri.v2.connectedNoTools": "Connected · no tools",
			"ri.v2.connecting": "Connecting",
			"ri.v2.reconnecting": "Reconnecting",
			"ri.v2.waiting": "Waiting for authorization",
			"ri.v2.failed": "Connection failed",
			"ri.v2.unknown": "Unknown",
			"ri.v2.viaMiddle": "via middle layer",
			"ri.v2.direct": "direct",
			"ri.v2.toolsCount": "{n} tools",
			"ri.v2.tokensApprox": "~{n} tokens",
			"ri.v2.toolsAvailable": "{enabled} / {total} available",
			"ri.v2.noToolsExposed": "Connected, but this server currently exposes no tools.",
			"ri.v2.advancedTitle": "Advanced settings",
			"ri.v2.advancedSub": "Routing overrides · tool budget · apply timing",
			"ri.v2.searchGlyph": "Search",
			"ri.toolNoMatch": "No tool matches the filter."
		};
		const zh = {
			"ri.nav": "MCP 与技能管理面板",
			"ri.mcpTab": "MCP 服务器",
			"ri.skillTab": "技能",
			"ri.refresh": "刷新",
			"ri.loading": "加载中…",
			"ri.empty": "暂无数据",
			"ri.session": "会话",
			"ri.preset": "预设",
			"ri.cwd": "工作目录",
			"ri.statMcpServers": "{n} 个服务器",
			"ri.statMcpDisabled": "{n} 个已停用",
			"ri.statMcpToolsEffective": "MCP 工具启用 {enabled} / {total}（分母仅含已挂载 server）",
			"ri.statMcpTokensEffective": "约 {enabled}k / {total}k token",
			"ri.statToolsAll": "全部工具 {n} 个",
			"ri.toolEnabledCaliber": "工具级启用数：被禁用的工具在装配提示词时被剔除（server 级隐藏与工作区过滤不计入这个数）。",
			"ri.budgetLabel": "工具预算",
			"ri.budgetOver": "{used} / {budget} 个工具 —— 已超预算",
			"ri.budgetOk": "{used} / {budget} 个工具",
			"ri.budgetSet": "设置",
			"ri.budgetClear": "清除",
			"ri.budgetInvalid": "请输入正整数（如 350）。本次未改动任何设置 —— 要清空预算请点「清除」。",
			"ri.budgetHint": "部分 provider 对单次请求的工具数有上限（grok 约 350，请以实际为准）。这里统计请求内的全部工具，不只是 MCP 工具。",
			"ri.budgetSourceRequest": "取数口径：本会话上一次已落盘请求的装配后工具表（真值，有一轮延迟）。",
			"ri.budgetSourceRegistry": "尚无已落盘请求 —— 回退工具注册表估算（不扣 server 级隐藏），仅供参考。",
			"ri.statSkills": "{n} 个技能",
			"ri.statSkillsVisible": "{n} 个模型可见",
			"ri.statusActive": "运行中",
			"ri.statusDisabled": "已停用",
			"ri.statusIdle": "无工具",
			"ri.statusFailed": "异常",
			"ri.statusUnregistered": "未注册工具",
			"ri.statusUnregisteredHint": "该行已启用且在运行，但**零工具注册** —— 子进程多半没起来或空转（如缺项目索引）。下方列出的工具来自目录快照，不代表当前可用；dsh_mcp_call 会重试一次后失败。",
			"ri.toolsCount": "{n} 个工具",
			"ri.tokensCount": "约 {n}k token",
			"ri.transport": "传输",
			"ri.disable": "停用",
			"ri.enable": "启用",
			"ri.pending": "处理中…",
			"ri.addMcp": "添加 MCP",
			"ri.addMcpPasteHint": "粘贴其它 harness 的 mcpServers JSON（如 Claude Code 的 .mcp.json），转换预览后确认添加。",
			"ri.addMcpTarget": "目标",
			"ri.addMcpTargetGlobal": "全局",
			"ri.addMcpTargetProject": "项目",
			"ri.addMcpNoWorkspace": "无会话工作空间，无法添加项目 MCP。",
			"ri.addMcpPreview": "转换预览",
			"ri.addMcpPreviewNames": "解析到",
			"ri.addMcpConfirm": "确认添加",
			"ri.addMcpCancel": "关闭",
			"ri.addMcpError": "操作失败：{error}",
			"ri.projectBadge": "项目",
			"ri.toolListShow": "工具",
			"ri.toolListHide": "工具",
			"ri.moreConfig": "更多配置…",
			"ri.cfgTitle": "挂载配置",
			"ri.cfgClose": "关闭",
			"ri.cfgSave": "保存并应用",
			"ri.cfgTransport": "transport（stdio | streamable-http）",
			"ri.cfgCommand": "command（stdio 必填）",
			"ri.cfgArgs": "args（每行一项）",
			"ri.cfgCwd": "cwd（子进程工作目录）",
			"ri.cfgUrl": "url（streamable-http 必填）",
			"ri.cfgHeaders": "headers（每行 key=value）",
			"ri.cfgEnv": "env（每行 key=value）",
			"ri.cfgTimeout": "toolCallTimeoutMs",
			"ri.cfgFailOnStartup": "failOnStartupError（true | false）",
			"ri.cfgSavedLive": "已保存并热应用——该 server 已按新配置重启。",
			"ri.cfgSavedRestart": "意图已保存，但热应用失败：{err}。下次重启会物化进预设文件。",
			"ri.cfgNextSessionHint": "当前生效时机为「下次生效」：热应用仍立即执行，预设文件在启动时写入。",
			"ri.cfgMissingCwdHint": "当前没有 cwd。按工作目录解析项目的 MCP（如 codegraph）在 cwd 指向项目根之前会注册零个工具。",
			"ri.addSkill": "创建技能",
			"ri.addSkillDropTitle": "上传进行智能解析",
			"ri.addSkillDropDesc": "选择或拖入单个 .md 文件，YAML frontmatter 填充技能名称与描述，其余进入指令栏。",
			"ri.addSkillName": "技能名称",
			"ri.addSkillNamePh": "为该技能起一个简短、易识别的名称（例如 codemap）",
			"ri.addSkillNameInvalid": "名称需为 kebab-case（小写字母/数字/连字符）。",
			"ri.addSkillDesc": "描述",
			"ri.addSkillDescPh": "该技能应该在何时使用？例如：当用户询问项目结构或文件关系时",
			"ri.addSkillBody": "指令",
			"ri.addSkillBodyPh": "定义该技能激活时模型应如何行为。例如：\n# codemap\n## Commands\n## When to Use\n## Output Interpretation\n## Examples",
			"ri.addSkillConfirm": "确认",
			"ri.addSkillCancel": "取消",
			"ri.addSkillError": "操作失败：{error}",
			"ri.skillSource": "来源：{source}",
			"ri.modelVisible": "模型可见",
			"ri.modelHidden": "模型隐藏",
			"ri.modelViaMiddleLayer": "经中间层取用",
			"ri.modelViaMiddleLayerHint": "本轮模型看不到它：中间层隐藏范围为「全部 MCP server」且本模型走中间层，这些工具已被装配过滤整条剔除，改经 dsh_mcp_search / dsh_mcp_call 取用（server 仍在运行）。",
			"ri.userVisible": "用户可用",
			"ri.toggleOffHint": "释放上下文：工具立即从模型目录消失。",
			"ri.toggleOnHint": "无需重启即可恢复工具。",
			"ri.toggleError": "切换失败：{error}",
			"ri.skillToggleOffHint": "将该技能从模型目录移除。",
			"ri.skillToggleOnHint": "恢复该技能的模型可见性。",
			"ri.cacheWarn": "会话中途开关会使本会话的 Prompt Cache 失效，下次请求按 miss 费率计费（约为 hit 的 5~12.5 倍），建议在会话边界操作。",
			"ri.cacheWarnDismiss": "知道了",
			"ri.applyTiming": "生效时机",
			"ri.applyImmediate": "立即生效",
			"ri.applyNextSession": "下次会话生效",
			"ri.applyModeDesc": "用户手动启停开关 与 AI 中间层调用的区别：\n· 立即生效（默认）：手动开关会在下一轮对话立即改变模型看到的工具集，导致该轮起前缀缓存 100% 失效、按 miss 费率计费（约为 hit 的 5~12.5 倍）；适合需要马上释放/恢复上下文时。\n· 下次会话生效：手动开关只记录意图，当前会话全程工具集不变（零缓存失效、零额外费用），直到新开一个会话（其首次请求前）或重启 DSH 才生效；注意此时当前会话不会因为你关掉某 MCP 而立刻释放上下文（可用\"立即应用\"强制生效）。\n· 两者共同点：AI 中间层对已停用 MCP 的按需调用（dsh_mcp_search / dsh_mcp_call）始终可用——它在模型请求之外临时启用并调用，不改变每轮请求前缀，因此不会造成缓存 miss；只有\"手动开关\"才会改变前缀、从而可能造成 miss。",
			"ri.applyPendingBtn": "立即应用待生效变更",
			"ri.applyDeferredHint": "已记录意图，将在下次（新）会话或 DSH 重启后生效。",
			"ri.pendingBadge": "待生效",
			"ri.aiOwnedBadge": "AI 临时启用",
			"ri.aiOwnedHint": "该行由模型经 dsh_mcp_call 临时启用（AI 中间层）。它对模型保持不可见，空闲约 30s 后自动关闭——与你手动打开不同：不占上下文、不改每轮工具前缀、无缓存代价。",
			"ri.applyPendingConfirm": "立即应用待生效变更？该操作会让工具前缀在下一轮发生变化——本次会话在该轮丢失前缀缓存（KV-Cache 100% miss，费率约为 hit 的 5–12.5 倍）。确认继续？",
			"ri.appliedPending": "已应用 {n} 项待生效变更。",
			"ri.autoManageTitle": "AI 中间层",
			"ri.autoManageOn": "已开启",
			"ri.autoManageOff": "已关闭",
			"ri.autoManageDescOn": "停用的 MCP 服务器对模型隐藏，需要时经 dsh_mcp_search / dsh_mcp_call 按需调用（保活启用 + 空闲回收）；你手动打开的服务器保持模型可见（如 memory 高灵敏召回、filesystem 直接读写）；AI 临时启用的服务器不会污染上下文。用户手动启用的服务器不会被自动停用。",
			"ri.autoManageDescOff": "关闭后：已启用 MCP 服务器的工具直接对模型可见（经典模式）。",
			"ri.hidesLabel": "中间层隐藏",
			"ri.hidesDisabled": "仅手动停用的 server",
			"ri.hidesAll": "全部 MCP server",
			"ri.hidesDescDisabled": "只有你手动停用的 server 走中间层；保持启用的 server 仍对模型完全可见 —— 单个 450 工具的 server 就足以顶穿 provider 的工具数上限。",
			"ri.hidesDescAll": "对中间层生效的模型隐藏**全部** MCP server（含你手动启用的），一律经 dsh_mcp_search / dsh_mcp_call 取用。server 保持运行，所以中间层未生效的模型照样直接看到全部工具。",
			"ri.routeTitle": "按模型覆盖",
			"ri.routeDesc": "按模型路由决定中间层是否生效。查表顺序：provider/model → provider → 总开关。覆盖项设为「强制开」时，即使总开关关闭也会挂载中间层。",
			"ri.routeInherit": "跟随总开关",
			"ri.routeOn": "强制开",
			"ri.routeOff": "强制关",
			"ri.routeCurrent": "当前解析到的路由",
			"ri.routeActive": "面板绑定会话：{state} · {route}",
			"ri.routeActiveFollow": "跟随当前会话：{state} · {route}",
			"ri.routeActiveOn": "中间层已生效",
			"ri.routeActiveOff": "中间层未生效",
			"ri.routeSourceModel": "按模型规则",
			"ri.routeSourceProvider": "按 provider 规则",
			"ri.routeSourceMaster": "按总开关",
			"ri.routeSourceNoRoute": "模型未知 —— 只看总开关",
			"ri.routeUnknown": "未知模型",
			"ri.routeNoRouteHint": "本次没有解析出会话模型（诊断装配或路由服务缺失），因此只有总开关参与判定 —— 按模型覆盖在此无从生效。这不是「覆盖没起作用」，而是路由本身未知。",
			"ri.routeMounted": "中间层已挂载（控制工具对表中的模型可见）。",
			"ri.routeNotMounted": "中间层未挂载。",
			"ri.routePersistedOnly": "已保存，未生效",
			"ri.routePersistedHint": "该覆盖项已持久化进 state.json，但当前不生效：本次中间层挂载失败，运行期表（gate 实际读的那张表）被清空，而你的意图被保留。可在此删除或重设，下次启动会重试挂载。",
			"ri.routeEmpty": "暂无可列出的路由（无会话模型且没有覆盖项）。",
			"ri.routeCatalogHint": "下方目录来自宿主的 llm 服务：可为任意 provider 或模型预置规则，不必先切到该模型。",
			"ri.routeCatalogEmpty": "宿主 llm 服务未提供 provider 目录（精简组合下没有 llm 目录）。下方仍列出已配置的键。",
			"ri.routeCatalogModels": "{n} 个模型",
			"ri.routeCatalogExpand": "展开 / 折叠该 provider 的模型列表",
			"ri.routeCatalogNoModels": "该 provider 未返回模型。",
			"ri.routeCatalogFailed": "provider 目录不可用：{error} —— 已降级为只列出已配置的键。",
			"ri.routeCatalogMissingEndpoint": "端点未注册（更新插件后需重启 DSH）",
			"ri.routeConfigured": "其它键（已配置或当前解析到的路由）",
			"ri.toolFilter": "过滤工具…",
			"ri.toolBulkDisableAll": "全部禁用",
			"ri.toolBulkEnableAll": "全部启用",
			"ri.toolBulkDisableFiltered": "禁用筛出的 {n} 个",
			"ri.toolBulkEnableFiltered": "启用筛出的 {n} 个",
			"ri.toolBulkDone": "已改动 {n} 个工具。",
			"ri.toolBulkIgnored": "有 {n} 条未识别（目录可能已变）。",
			"ri.toolEnabledOf": "{total} 个工具中启用 {enabled} 个",
			"ri.v2.live": "托管在线",
			"ri.v2.mRuntime": "运行状态",
			"ri.v2.mRuntimeHint": "官方托管",
			"ri.v2.mTools": "可用工具",
			"ri.v2.mToolsHint": "覆盖 {servers} 个服务",
			"ri.v2.mExposure": "模型暴露方式",
			"ri.v2.mProgressive": "渐进披露",
			"ri.v2.mDirect": "原生直连",
			"ri.v2.mProgressiveHint": "按需检索 → 直派",
			"ri.v2.mDirectHint": "原生工具声明",
			"ri.v2.mDeclared": "模型直连声明",
			"ri.v2.mDeclaredValue": "0",
			"ri.v2.mDeclaredHint": "仅 search / call 入口",
			"ri.v2.autoOnDesc": "MCP 工具不进入模型工具表。模型用 dsh_mcp_search 检索，再经 dsh_mcp_call 按需调用；服务保持常驻，工具声明不随调用抖动。",
			"ri.v2.autoOffDesc": "MCP 工具按原生方式直接进入模型工具表。",
			"ri.v2.hidesDisabledDesc": "仅隐藏配置中标记为停用的 server；中间层生效时，其余 server 仍对模型直接可见。",
			"ri.v2.hidesAllDesc": "全部已连接的 MCP server 仍可随时经 dsh_mcp_call 取用，但不会进入启用中间层模型的工具声明。",
			"ri.v2.serversTitle": "MCP 服务",
			"ri.v2.searchPlaceholder": "筛选服务…",
			"ri.v2.noMatch": "没有匹配的 MCP 服务。",
			"ri.v2.connected": "运行中",
			"ri.v2.connectedNoTools": "已连接 · 暂无工具",
			"ri.v2.connecting": "连接中",
			"ri.v2.reconnecting": "重连中",
			"ri.v2.waiting": "等待授权",
			"ri.v2.failed": "连接失败",
			"ri.v2.unknown": "状态未知",
			"ri.v2.viaMiddle": "经中间层取用",
			"ri.v2.direct": "直连",
			"ri.v2.toolsCount": "{n} 个工具",
			"ri.v2.tokensApprox": "约 {n} token",
			"ri.v2.toolsAvailable": "{enabled} / {total} 可用",
			"ri.v2.noToolsExposed": "服务已连接，但当前没有提供工具。",
			"ri.v2.advancedTitle": "高级设置",
			"ri.v2.advancedSub": "按模型路由 · 工具预算 · 生效时机",
			"ri.v2.searchGlyph": "搜索",
			"ri.toolNoMatch": "没有匹配的工具。"
		};
		//#endregion
		//#region src/client/index.ts
		/**
		* Client 半区入口：注册 settings.section「MCP 与技能管理面板」页（MCP / 技能 双标签）。
		* 参考 ui-settings-plugins 的 settings.section 注册形态（id/order/label/locale 必带）。
		*
		* 平台类型（slots/locale）在本仓库无闭包类型可用，这里声明最小契约（P2-3 可维护性
		* 批次，替换此前的 any），与宿主实际签名对齐即可 —— 注册参数不匹配会在启动时报错。
		*/
		const inject = ["slots", "locale"];
		function apply(ctx) {
			const t = ctx.locale.bind(NS);
			ctx.effect(() => ctx.locale.register(NS, {
				zh,
				en
			}), "runtime-inventory: dictionaries");
			ctx.slots.inject("settings.section", () => ctx.slots.register({
				name: "settings.section",
				id: "runtime-inventory",
				order: 30,
				label: () => t("ri.nav"),
				locale: NS
			}, RuntimeInventorySection));
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
