import { CreateMLCEngine } from "https://esm.run/@mlc-ai/web-llm";

"use strict";

(function () {
  const STORAGE_KEY = "splitease:v1";
  const MAX_NAME_LENGTH = 40;
  const MAX_DESCRIPTION_LENGTH = 120;
  const MAX_TITLE_LENGTH = 80;

  const numberFormatter = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  const state = {
    tripTitle: "",
    members: [],
    expenses: []
  };

  const formState = {
    participantIds: new Set()
  };

  const els = {
    tripTitle: document.getElementById("trip-title"),
    memberForm: document.getElementById("member-form"),
    memberName: document.getElementById("member-name"),
    memberMessage: document.getElementById("member-message"),
    memberTags: document.getElementById("member-tags"),
    membersEmpty: document.getElementById("members-empty"),
    memberCount: document.getElementById("member-count"),
    memberCountInline: document.getElementById("member-count-inline"),
    demoBtn: document.getElementById("demo-btn"),
    resetBtn: document.getElementById("reset-btn"),
    expenseForm: document.getElementById("expense-form"),
    expenseDescription: document.getElementById("expense-description"),
    expenseAmount: document.getElementById("expense-amount"),
    paidBy: document.getElementById("paid-by"),
    participantFieldset: document.getElementById("participant-fieldset"),
    participantCheckboxes: document.getElementById("participant-checkboxes"),
    expenseMessage: document.getElementById("expense-message"),
    expenseHint: document.getElementById("expense-hint"),
    addExpenseBtn: document.getElementById("add-expense-btn"),
    expenseCount: document.getElementById("expense-count"),
    totalSpend: document.getElementById("total-spend"),
    totalExpenses: document.getElementById("total-expenses"),
    summaryMembers: document.getElementById("summary-members"),
    balanceList: document.getElementById("balance-list"),
    balancesEmpty: document.getElementById("balances-empty"),
    settlementList: document.getElementById("settlement-list"),
    settlementEmpty: document.getElementById("settlement-empty"),
    copySummaryBtn: document.getElementById("copy-summary-btn"),
    historyCount: document.getElementById("history-count"),
    expenseHistory: document.getElementById("expense-history"),
    historyEmpty: document.getElementById("history-empty"),
    toast: document.getElementById("toast"),
    chatToggle: document.getElementById("chat-toggle"),
    chatPanel: document.getElementById("chat-panel"),
    chatClose: document.getElementById("chat-close"),
    chatModel: document.getElementById("chat-model"),
    chatStatus: document.getElementById("chat-status"),
    chatProgress: document.getElementById("chat-progress"),
    chatProgressFill: document.getElementById("chat-progress-fill"),
    chatProgressText: document.getElementById("chat-progress-text"),
    chatMessages: document.getElementById("chat-messages"),
    chatLoad: document.getElementById("chat-load"),
    chatForm: document.getElementById("chat-form"),
    chatInput: document.getElementById("chat-input"),
    chatSend: document.getElementById("chat-send"),
    chatChips: document.querySelectorAll(".chat-chip")
  };

  let toastTimer = null;

  const chatState = {
    engine: null,
    ready: false,
    loading: false,
    history: []
  };

  function createId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  function normalizeName(value) {
    return String(value).trim().replace(/\s+/g, " ");
  }

  function formatINR(cents) {
    return "₹" + numberFormatter.format(cents / 100);
  }

  function formatSignedBalance(cents) {
    if (cents > 0) {
      return "+₹" + numberFormatter.format(cents / 100);
    }
    if (cents < 0) {
      return "-₹" + numberFormatter.format(Math.abs(cents) / 100);
    }
    return "₹0.00";
  }

  function getMember(id) {
    return state.members.find(function (member) {
      return member.id === id;
    }) || null;
  }

  function setMemberMessage(message, type) {
    els.memberMessage.textContent = message;
    els.memberMessage.className = "form-message" + (type ? " " + type : "");
  }

  function setExpenseMessage(message, type) {
    els.expenseMessage.textContent = message;
    els.expenseMessage.className = "form-message" + (type ? " " + type : "");
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    els.toast.textContent = message;
    els.toast.classList.add("is-visible");
    toastTimer = window.setTimeout(function () {
      els.toast.classList.remove("is-visible");
    }, 2400);
  }

  function allocateShares(totalCents, count) {
    const base = Math.floor(totalCents / count);
    const remainder = totalCents % count;
    const shares = new Array(count).fill(base);

    for (let index = 0; index < remainder; index += 1) {
      shares[index] += 1;
    }

    return shares;
  }

  function calculateBalances(expenses, members) {
    const balances = new Map();

    members.forEach(function (member) {
      balances.set(member.id, 0);
    });

    expenses.forEach(function (expense) {
      if (!balances.has(expense.paidById)) {
        return;
      }

      balances.set(expense.paidById, balances.get(expense.paidById) + expense.amountCents);

      const participantIds = expense.participantIds.filter(function (id) {
        return balances.has(id);
      });

      if (participantIds.length === 0) {
        return;
      }

      const shares = allocateShares(expense.amountCents, participantIds.length);

      participantIds.forEach(function (id, index) {
        balances.set(id, balances.get(id) - shares[index]);
      });
    });

    return balances;
  }

  function buildSettlementPlan(expenses, members) {
    const balances = calculateBalances(expenses, members);
    const debtors = [];
    const creditors = [];

    members.forEach(function (member) {
      const balance = balances.get(member.id) || 0;

      if (balance < 0) {
        debtors.push({ member: member, balance: balance });
      } else if (balance > 0) {
        creditors.push({ member: member, balance: balance });
      }
    });

    debtors.sort(function (a, b) {
      return a.balance - b.balance;
    });

    creditors.sort(function (a, b) {
      return b.balance - a.balance;
    });

    const plan = [];
    let debtorIndex = 0;
    let creditorIndex = 0;

    while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
      const debtor = debtors[debtorIndex];
      const creditor = creditors[creditorIndex];
      const amount = Math.min(-debtor.balance, creditor.balance);

      if (amount > 0) {
        plan.push({
          from: debtor.member.name,
          to: creditor.member.name,
          amountCents: amount
        });
      }

      debtor.balance += amount;
      creditor.balance -= amount;

      if (debtor.balance === 0) {
        debtorIndex += 1;
      }

      if (creditor.balance === 0) {
        creditorIndex += 1;
      }
    }

    return plan;
  }

  function loadState() {
    let raw = null;

    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      return;
    }

    if (!raw) {
      return;
    }

    try {
      const parsed = JSON.parse(raw);

      if (!parsed || typeof parsed !== "object") {
        return;
      }

      const seenMemberIds = new Set();
      const members = [];

      if (Array.isArray(parsed.members)) {
        parsed.members.forEach(function (member) {
          if (
            member &&
            typeof member === "object" &&
            typeof member.id === "string" &&
            typeof member.name === "string" &&
            member.id &&
            member.name.trim() &&
            !seenMemberIds.has(member.id)
          ) {
            seenMemberIds.add(member.id);
            members.push({
              id: member.id,
              name: normalizeName(member.name).slice(0, MAX_NAME_LENGTH)
            });
          }
        });
      }

      const memberIds = new Set(members.map(function (member) {
        return member.id;
      }));

      const expenses = [];

      if (Array.isArray(parsed.expenses)) {
        const seenExpenseIds = new Set();

        parsed.expenses.forEach(function (expense) {
          if (
            !expense ||
            typeof expense !== "object" ||
            typeof expense.id !== "string" ||
            !expense.id ||
            seenExpenseIds.has(expense.id) ||
            typeof expense.description !== "string" ||
            !expense.description.trim() ||
            !Number.isInteger(expense.amountCents) ||
            expense.amountCents <= 0 ||
            typeof expense.paidById !== "string" ||
            !memberIds.has(expense.paidById) ||
            !Array.isArray(expense.participantIds)
          ) {
            return;
          }

          seenExpenseIds.add(expense.id);

          const participantIds = [...new Set(
            expense.participantIds.filter(function (id) {
              return typeof id === "string" && memberIds.has(id);
            })
          )];

          if (participantIds.length === 0) {
            return;
          }

          expenses.push({
            id: expense.id,
            description: normalizeName(expense.description).slice(0, MAX_DESCRIPTION_LENGTH),
            amountCents: expense.amountCents,
            paidById: expense.paidById,
            participantIds: participantIds
          });
        });
      }

      state.tripTitle = typeof parsed.tripTitle === "string"
        ? parsed.tripTitle.slice(0, MAX_TITLE_LENGTH)
        : "";
      state.members = members;
      state.expenses = expenses;
      formState.participantIds = new Set(members.map(function (member) {
        return member.id;
      }));
    } catch (error) {
      state.tripTitle = "";
      state.members = [];
      state.expenses = [];
      formState.participantIds = new Set();
    }
  }

  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      showToast("Changes could not be saved in this browser.");
    }
  }

  function renderMembers() {
    const count = state.members.length;

    els.memberCount.textContent = count + (count === 1 ? " member" : " members");
    els.memberCountInline.textContent = String(count);
    els.membersEmpty.hidden = count > 0;

    els.memberTags.replaceChildren();

    state.members.forEach(function (member) {
      const item = document.createElement("li");
      item.className = "member-tag";

      const avatar = document.createElement("span");
      avatar.className = "member-avatar";
      avatar.setAttribute("aria-hidden", "true");
      avatar.textContent = member.name.charAt(0).toUpperCase();

      const name = document.createElement("span");
      name.textContent = member.name;

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "remove-member";
      remove.textContent = "×";
      remove.dataset.id = member.id;
      remove.setAttribute("aria-label", "Remove " + member.name);

      item.append(avatar, name, remove);
      els.memberTags.append(item);
    });

    renderParticipantCheckboxes();
    renderPaidByOptions();
    updateExpenseAvailability();
  }

  function renderParticipantCheckboxes() {
    els.participantCheckboxes.replaceChildren();

    state.members.forEach(function (member) {
      const label = document.createElement("label");
      label.className = "checkbox-label";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = member.id;
      checkbox.checked = formState.participantIds.has(member.id);

      checkbox.addEventListener("change", function () {
        if (checkbox.checked) {
          formState.participantIds.add(member.id);
        } else {
          formState.participantIds.delete(member.id);
        }
      });

      const text = document.createElement("span");
      text.textContent = member.name;

      label.append(checkbox, text);
      els.participantCheckboxes.append(label);
    });
  }

  function renderPaidByOptions() {
    const previousValue = els.paidBy.value;

    els.paidBy.replaceChildren();

    if (state.members.length === 0) {
      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = "Add a member first";
      els.paidBy.append(placeholder);
      els.paidBy.disabled = true;
      return;
    }

    els.paidBy.disabled = false;

    state.members.forEach(function (member) {
      const option = document.createElement("option");
      option.value = member.id;
      option.textContent = member.name;
      els.paidBy.append(option);
    });

    if ([...els.paidBy.options].some(function (option) {
      return option.value === previousValue;
    })) {
      els.paidBy.value = previousValue;
    } else {
      els.paidBy.value = state.members[0].id;
    }
  }

  function updateExpenseAvailability() {
    const hasMembers = state.members.length > 0;

    els.expenseForm.querySelectorAll("input, select, button").forEach(function (element) {
      if (element.type !== "submit" && element.id !== "add-expense-btn") {
        element.disabled = !hasMembers;
      }
    });

    els.addExpenseBtn.disabled = !hasMembers;
    els.participantFieldset.disabled = !hasMembers;
    els.expenseHint.hidden = hasMembers;
  }

  function renderSummary() {
    const totalCents = state.expenses.reduce(function (sum, expense) {
      return sum + expense.amountCents;
    }, 0);

    els.totalSpend.textContent = formatINR(totalCents);
    els.totalExpenses.textContent = String(state.expenses.length);
    els.summaryMembers.textContent = String(state.members.length);
    els.expenseCount.textContent = state.expenses.length + (state.expenses.length === 1 ? " expense" : " expenses");
  }

  function renderBalances() {
    const balances = calculateBalances(state.expenses, state.members);
    els.balanceList.replaceChildren();

    if (state.members.length === 0) {
      els.balancesEmpty.hidden = false;
      return;
    }

    els.balancesEmpty.hidden = true;

    state.members.forEach(function (member) {
      const balance = balances.get(member.id) || 0;
      const row = document.createElement("li");
      row.className = "balance-row";

      const name = document.createElement("span");
      name.className = "balance-name";
      name.textContent = member.name;

      const amount = document.createElement("span");
      amount.className = "balance-amount ";
      if (balance > 0) {
        amount.classList.add("balance-positive");
      } else if (balance < 0) {
        amount.classList.add("balance-negative");
      } else {
        amount.classList.add("balance-zero");
      }
      amount.textContent = formatSignedBalance(balance);

      row.append(name, amount);
      els.balanceList.append(row);
    });
  }

  function renderSettlements() {
    const plan = buildSettlementPlan(state.expenses, state.members);
    els.settlementList.replaceChildren();

    if (plan.length === 0) {
      els.settlementEmpty.hidden = false;
      return;
    }

    els.settlementEmpty.hidden = true;

    plan.forEach(function (item) {
      const listItem = document.createElement("li");
      listItem.className = "settlement-item";

      const flow = document.createElement("div");
      flow.className = "settlement-flow";

      const from = document.createElement("span");
      from.className = "settlement-from";
      from.textContent = item.from;

      const arrow = document.createElement("span");
      arrow.className = "settlement-arrow";
      arrow.setAttribute("aria-hidden", "true");
      arrow.textContent = "→";

      const to = document.createElement("span");
      to.className = "settlement-to";
      to.textContent = item.to;

      flow.append(from, arrow, to);

      const amount = document.createElement("span");
      amount.className = "settlement-amount";
      amount.textContent = formatINR(item.amountCents);

      listItem.append(flow, amount);
      els.settlementList.append(listItem);
    });
  }

  function renderHistory() {
    els.historyCount.textContent = state.expenses.length + (state.expenses.length === 1 ? " entry" : " entries");
    els.historyEmpty.hidden = state.expenses.length > 0;
    els.expenseHistory.replaceChildren();

    [...state.expenses].reverse().forEach(function (expense) {
      const payer = getMember(expense.paidById);
      const participants = expense.participantIds.map(getMember).filter(Boolean);

      const article = document.createElement("article");
      article.className = "expense-item";

      const top = document.createElement("div");
      top.className = "expense-top";

      const info = document.createElement("div");
      info.className = "expense-info";

      const description = document.createElement("h3");
      description.className = "expense-description";
      description.textContent = expense.description;

      const paidBy = document.createElement("p");
      paidBy.className = "expense-meta";
      paidBy.textContent = "Paid by " + (payer ? payer.name : "Unknown member") + " · " + formatINR(expense.amountCents);

      const included = document.createElement("p");
      included.className = "expense-meta";
      included.textContent = "Included: " + participants.map(function (member) {
        return member.name;
      }).join(", ");

      info.append(description, paidBy, included);

      const actions = document.createElement("div");
      actions.className = "expense-actions";

      const amount = document.createElement("span");
      amount.className = "expense-amount";
      amount.textContent = formatINR(expense.amountCents);

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "delete-expense";
      deleteButton.textContent = "Delete";
      deleteButton.dataset.id = expense.id;
      deleteButton.setAttribute("aria-label", "Delete expense: " + expense.description);

      actions.append(amount, deleteButton);
      top.append(info, actions);
      article.append(top);
      els.expenseHistory.append(article);
    });
  }

  function renderAll() {
    renderMembers();
    renderSummary();
    renderBalances();
    renderSettlements();
    renderHistory();
  }

  function addMember(rawName) {
    const name = normalizeName(rawName);

    if (!name) {
      setMemberMessage("Please enter a name.", "error");
      els.memberName.focus();
      return;
    }

    if (name.length > MAX_NAME_LENGTH) {
      setMemberMessage("Names must be " + MAX_NAME_LENGTH + " characters or fewer.", "error");
      return;
    }

    const duplicate = state.members.some(function (member) {
      return member.name.toLowerCase() === name.toLowerCase();
    });

    if (duplicate) {
      setMemberMessage("That person is already in the group.", "error");
      els.memberName.focus();
      return;
    }

    const member = {
      id: createId(),
      name: name
    };

    state.members.push(member);
    formState.participantIds.add(member.id);

    els.memberName.value = "";
    setMemberMessage("Member added.", "success");
    saveState();
    renderAll();
    els.memberName.focus();
  }

  function removeMember(id) {
    const member = getMember(id);

    if (!member) {
      return;
    }

    const remainingMembers = state.members.filter(function (item) {
      return item.id !== id;
    });

    state.members = remainingMembers;

    if (remainingMembers.length === 0) {
      state.expenses = [];
      formState.participantIds.clear();
    } else {
      state.expenses = state.expenses.map(function (expense) {
        let paidById = expense.paidById;

        if (paidById === id) {
          paidById = remainingMembers[0].id;
        }

        const participantIds = expense.participantIds.filter(function (participantId) {
          return participantId !== id;
        });

        return Object.assign({}, expense, {
          paidById: paidById,
          participantIds: participantIds
        });
      }).filter(function (expense) {
        return expense.participantIds.length > 0;
      });

      formState.participantIds.delete(id);
    }

    if (remainingMembers.length === 0) {
      formState.participantIds.clear();
    }

    saveState();
    renderAll();
    showToast(member.name + " removed.");
  }

  function addExpense(event) {
    event.preventDefault();
    setExpenseMessage("", "");

    const description = normalizeName(els.expenseDescription.value);

    if (!description) {
      setExpenseMessage("Please enter a description.", "error");
      els.expenseDescription.focus();
      return;
    }

    if (description.length > MAX_DESCRIPTION_LENGTH) {
      setExpenseMessage("Description must be " + MAX_DESCRIPTION_LENGTH + " characters or fewer.", "error");
      els.expenseDescription.focus();
      return;
    }

    const amountValue = els.expenseAmount.value.trim();
    const amountNumber = Number(amountValue);

    if (!Number.isFinite(amountNumber) || amountNumber <= 0) {
      setExpenseMessage("Enter an amount greater than zero.", "error");
      els.expenseAmount.focus();
      return;
    }

    const amountCents = Math.round(amountNumber * 100);

    if (!Number.isFinite(amountCents) || amountCents <= 0) {
      setExpenseMessage("Enter a valid amount.", "error");
      els.expenseAmount.focus();
      return;
    }

    const paidById = els.paidBy.value;

    if (!state.members.some(function (member) {
      return member.id === paidById;
    })) {
      setExpenseMessage("Select a valid payer.", "error");
      els.paidBy.focus();
      return;
    }

    const participantIds = state.members
      .filter(function (member) {
        return formState.participantIds.has(member.id);
      })
      .map(function (member) {
        return member.id;
      });

    if (participantIds.length === 0) {
      setExpenseMessage("Select at least one participant.", "error");
      return;
    }

    state.expenses.push({
      id: createId(),
      description: description,
      amountCents: amountCents,
      paidById: paidById,
      participantIds: participantIds
    });

    els.expenseDescription.value = "";
    els.expenseAmount.value = "";
    els.expenseDescription.focus();

    setExpenseMessage("Expense added.", "success");
    saveState();
    renderSummary();
    renderBalances();
    renderSettlements();
    renderHistory();
  }

  function deleteExpense(id) {
    state.expenses = state.expenses.filter(function (expense) {
      return expense.id !== id;
    });

    saveState();
    renderAll();
    showToast("Expense deleted.");
  }

  function resetAll() {
    const confirmed = window.confirm("Reset SplitEase? This will remove the trip, all members, and all expenses. This cannot be undone.");

    if (!confirmed) {
      return;
    }

    state.tripTitle = "";
    state.members = [];
    state.expenses = [];
    formState.participantIds.clear();

    els.tripTitle.value = "";
    els.memberName.value = "";
    els.expenseDescription.value = "";
    els.expenseAmount.value = "";

    setMemberMessage("", "");
    setExpenseMessage("", "");

    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      // Ignore storage removal errors; the in-memory state is still cleared.
    }

    renderAll();
    showToast("All data reset.");
    els.tripTitle.focus();
  }

  function loadDemoData() {
    const demoMembers = [
      "Amit Sharma",
      "Rahul Verma",
      "Priya Patel",
      "Sneha Iyer",
      "Vikram Singh"
    ];

    const demoExpenses = [
      {
        description: "Round-trip flight bookings",
        amount: 18500.00,
        paidBy: "Amit Sharma",
        participants: ["Amit Sharma", "Rahul Verma", "Priya Patel", "Sneha Iyer", "Vikram Singh"]
      },
      {
        description: "Hotel stay (4 nights)",
        amount: 22400.00,
        paidBy: "Priya Patel",
        participants: ["Amit Sharma", "Rahul Verma", "Priya Patel", "Sneha Iyer", "Vikram Singh"]
      },
      {
        description: "Airport transfers",
        amount: 3200.00,
        paidBy: "Rahul Verma",
        participants: ["Amit Sharma", "Priya Patel", "Sneha Iyer", "Vikram Singh"]
      },
      {
        description: "Goa beach feast",
        amount: 4850.75,
        paidBy: "Vikram Singh",
        participants: ["Amit Sharma", "Rahul Verma", "Priya Patel", "Sneha Iyer", "Vikram Singh"]
      },
      {
        description: "Adventure activities",
        amount: 6750.00,
        paidBy: "Sneha Iyer",
        participants: ["Amit Sharma", "Rahul Verma", "Sneha Iyer", "Vikram Singh"]
      },
      {
        description: "Souvenirs & market",
        amount: 1275.50,
        paidBy: "Priya Patel",
        participants: ["Amit Sharma", "Rahul Verma", "Priya Patel", "Sneha Iyer", "Vikram Singh"]
      },
      {
        description: "Data, tips & misc",
        amount: 640.00,
        paidBy: "Rahul Verma",
        participants: ["Amit Sharma", "Rahul Verma", "Priya Patel", "Sneha Iyer", "Vikram Singh"]
      }
    ];

    state.tripTitle = "Goa Beach Trip";
    state.members = demoMembers.map(function (name) {
      return {
        id: createId(),
        name: name
      };
    });

    const memberIds = new Map(
      state.members.map(function (member) {
        return [member.name, member.id];
      })
    );

    state.expenses = demoExpenses.map(function (expense) {
      return {
        id: createId(),
        description: expense.description,
        amountCents: Math.round(expense.amount * 100),
        paidById: memberIds.get(expense.paidBy),
        participantIds: expense.participants.map(function (name) {
          return memberIds.get(name);
        })
      };
    });

    formState.participantIds = new Set(state.members.map(function (member) {
      return member.id;
    }));

    els.tripTitle.value = state.tripTitle;
    setMemberMessage("", "");
    setExpenseMessage("", "");

    saveState();
    renderAll();
    showToast("Demo data loaded.");
  }

  function buildWhatsAppSummary() {
    const totalCents = state.expenses.reduce(function (sum, expense) {
      return sum + expense.amountCents;
    }, 0);
    const plan = buildSettlementPlan(state.expenses, state.members);
    const title = state.tripTitle.trim() || "Untitled trip";

    const lines = [];
    lines.push("SplitEase summary");
    lines.push("Trip: " + title);
    lines.push("Total group spend: " + formatINR(totalCents));
    lines.push("Expenses: " + state.expenses.length);
    lines.push("");
    lines.push("Expenses:");

    if (state.expenses.length === 0) {
      lines.push("No expenses logged.");
    } else {
      [...state.expenses].reverse().forEach(function (expense) {
        const payer = getMember(expense.paidById);
        const participants = expense.participantIds.map(getMember).filter(Boolean);
        lines.push("- " + expense.description + " | " + formatINR(expense.amountCents) + " | Paid by " + (payer ? payer.name : "Unknown") + " | Included: " + participants.map(function (member) {
          return member.name;
        }).join(", "));
      });
    }

    lines.push("");
    lines.push("Settlement:");

    if (plan.length === 0) {
      lines.push("All balances are settled. No payments needed.");
    } else {
      plan.forEach(function (item) {
        lines.push(item.from + " pays " + item.to + " " + formatINR(item.amountCents));
      });
    }

    return lines.join("\n");
  }

  async function copySummary() {
    const summary = buildWhatsAppSummary();

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(summary);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = summary;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.left = "-9999px";
        document.body.append(textarea);
        textarea.select();
        const succeeded = document.execCommand("copy");
        textarea.remove();

        if (!succeeded) {
          throw new Error("Copy command failed");
        }
      }

      showToast("Copied!");
    } catch (error) {
      showToast("Copy failed. Select and copy the summary manually.");
    }
  }

  function buildChatContext() {
    const totalCents = state.expenses.reduce(function (sum, expense) {
      return sum + expense.amountCents;
    }, 0);
    const balances = calculateBalances(state.expenses, state.members);
    const plan = buildSettlementPlan(state.expenses, state.members);

    const lines = [];
    lines.push("You are SplitEase Local AI, a helpful assistant for a group expense app.");
    lines.push("Answer concisely and accurately using only the provided trip data.");
    lines.push("Trip title: " + (state.tripTitle.trim() || "Untitled trip"));
    lines.push("Members: " + (state.members.length ? state.members.map(function (m) { return m.name; }).join(", ") : "none"));
    lines.push("Total group spend: " + formatINR(totalCents));
    lines.push("Expenses:");
    if (state.expenses.length === 0) {
      lines.push("- none");
    } else {
      state.expenses.forEach(function (expense) {
        const payer = getMember(expense.paidById);
        const participants = expense.participantIds.map(getMember).filter(Boolean);
        lines.push("- " + expense.description + " | " + formatINR(expense.amountCents) + " | paid by " + (payer ? payer.name : "Unknown") + " | included: " + participants.map(function (m) { return m.name; }).join(", "));
      });
    }
    lines.push("Individual net balances (positive means owed money, negative means owes money):");
    if (state.members.length === 0) {
      lines.push("- none");
    } else {
      state.members.forEach(function (member) {
        lines.push("- " + member.name + ": " + formatSignedBalance(balances.get(member.id) || 0));
      });
    }
    lines.push("Suggested settlements:");
    if (plan.length === 0) {
      lines.push("- none");
    } else {
      plan.forEach(function (item) {
        lines.push("- " + item.from + " pays " + item.to + " " + formatINR(item.amountCents));
      });
    }
    return lines.join("\n");
  }

  function appendChatMessage(role, text) {
    const bubble = document.createElement("div");
    bubble.className = "chat-message chat-message-" + role;

    const label = document.createElement("span");
    label.className = "chat-message-label";
    label.textContent = role === "user" ? "You" : "AI";

    const content = document.createElement("p");
    content.className = "chat-message-text";
    content.textContent = text;

    bubble.append(label, content);
    els.chatMessages.append(bubble);
    els.chatMessages.scrollTop = els.chatMessages.scrollHeight;
    return content;
  }

  function setChatStatus(message, isError) {
    els.chatStatus.textContent = message;
    els.chatStatus.hidden = !message;
    els.chatStatus.className = "chat-status" + (isError ? " chat-status-error" : "");
  }

  async function sendChatMessage(text) {
    const message = String(text || "").trim();

    if (!message) {
      return;
    }

    if (!chatState.ready || !chatState.engine) {
      setChatStatus("Load the local AI model first.", true);
      return;
    }

    els.chatInput.value = "";
    appendChatMessage("user", message);
    chatState.history.push({ role: "user", content: message });

    const assistantContent = appendChatMessage("assistant", "");
    els.chatSend.disabled = true;
    els.chatInput.disabled = true;

    try {
      const messages = [{ role: "system", content: buildChatContext() }].concat(chatState.history);
      const stream = await chatState.engine.chat.completions.create({
        messages: messages,
        stream: true,
        temperature: 0.4,
        max_tokens: 512
      });

      let reply = "";

      for await (const chunk of stream) {
        const delta = chunk && chunk.choices && chunk.choices[0] && chunk.choices[0].delta
          ? chunk.choices[0].delta.content
          : "";

        if (delta) {
          reply += delta;
          assistantContent.textContent = reply;
          els.chatMessages.scrollTop = els.chatMessages.scrollHeight;
        }
      }

      chatState.history.push({ role: "assistant", content: reply || "I could not generate a response." });
      if (!reply) {
        assistantContent.textContent = "I could not generate a response.";
      }
    } catch (error) {
      assistantContent.textContent = "The local AI hit an error. Please try again.";
      setChatStatus("AI error: " + (error && error.message ? error.message : "unknown error"), true);
    } finally {
      els.chatSend.disabled = false;
      els.chatInput.disabled = false;
      els.chatInput.focus();
    }
  }

  async function loadChatModel() {
    if (chatState.loading || chatState.ready) {
      return;
    }

    if (!navigator.gpu) {
      setChatStatus("WebGPU is not supported in this browser. Try Chrome or Edge on a supported device.", true);
      els.chatLoad.disabled = true;
      return;
    }

    chatState.loading = true;
    els.chatLoad.disabled = true;
    els.chatProgress.hidden = false;
    els.chatProgressFill.style.width = "0%";
    els.chatProgressText.textContent = "Preparing model...";
    setChatStatus("Downloading and compiling the local model. This may take a moment.", false);

    try {
      chatState.engine = await CreateMLCEngine(els.chatModel.value, {
        initProgressCallback: function (report) {
          const progress = typeof report.progress === "number" ? report.progress : 0;
          const percent = Math.max(0, Math.min(100, Math.round(progress * 100)));
          els.chatProgressFill.style.width = percent + "%";
          els.chatProgressText.textContent = (report.text || "Loading model") + " · " + percent + "%";
        }
      });

      chatState.ready = true;
      els.chatLoad.hidden = true;
      els.chatProgress.hidden = true;
      els.chatInput.disabled = false;
      els.chatSend.disabled = false;
      setChatStatus("Local AI ready. Your data stays on this device.", false);
      appendChatMessage("assistant", "Hi! I can summarize your trip, explain balances, or draft a WhatsApp reminder.");
    } catch (error) {
      chatState.loading = false;
      els.chatLoad.disabled = false;
      els.chatProgress.hidden = true;
      setChatStatus("Model failed to load: " + (error && error.message ? error.message : "unknown error"), true);
    }
  }

  function openChat() {
    els.chatPanel.hidden = false;
    els.chatToggle.setAttribute("aria-expanded", "true");
    els.chatToggle.classList.add("is-open");

    if (!navigator.gpu) {
      setChatStatus("WebGPU is not supported in this browser. Try Chrome or Edge on a supported device.", true);
      els.chatLoad.disabled = true;
    }
  }

  function closeChat() {
    els.chatPanel.hidden = true;
    els.chatToggle.setAttribute("aria-expanded", "false");
    els.chatToggle.classList.remove("is-open");
  }

  function bindEvents() {
    els.memberForm.addEventListener("submit", function (event) {
      event.preventDefault();
      addMember(els.memberName.value);
    });

    els.memberName.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        addMember(els.memberName.value);
      }
    });

    els.memberTags.addEventListener("click", function (event) {
      const button = event.target.closest("button.remove-member[data-id]");

      if (!button) {
        return;
      }

      removeMember(button.dataset.id);
    });

    els.tripTitle.addEventListener("input", function () {
      state.tripTitle = els.tripTitle.value.slice(0, MAX_TITLE_LENGTH);
      saveState();
    });

    els.expenseForm.addEventListener("submit", addExpense);

    els.expenseHistory.addEventListener("click", function (event) {
      const button = event.target.closest("button.delete-expense[data-id]");

      if (!button) {
        return;
      }

      deleteExpense(button.dataset.id);
    });

    els.demoBtn.addEventListener("click", loadDemoData);
    els.resetBtn.addEventListener("click", resetAll);
    els.copySummaryBtn.addEventListener("click", copySummary);

    els.chatToggle.addEventListener("click", function () {
      if (els.chatPanel.hidden) {
        openChat();
      } else {
        closeChat();
      }
    });

    els.chatClose.addEventListener("click", closeChat);

    els.chatLoad.addEventListener("click", loadChatModel);

    els.chatModel.addEventListener("change", function () {
      if (chatState.engine) {
        chatState.engine = null;
        chatState.ready = false;
        chatState.loading = false;
        els.chatLoad.hidden = false;
        els.chatLoad.disabled = false;
        els.chatInput.disabled = true;
        els.chatSend.disabled = true;
        els.chatProgress.hidden = true;
        setChatStatus("Model changed. Load the new model to continue.", false);
      }
    });

    els.chatForm.addEventListener("submit", function (event) {
      event.preventDefault();
      sendChatMessage(els.chatInput.value);
    });

    els.chatChips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        sendChatMessage(chip.dataset.prompt);
      });
    });

    window.addEventListener("beforeunload", saveState);
  }

  function init() {
    loadState();
    els.tripTitle.value = state.tripTitle;
    bindEvents();
    renderAll();

    els.chatInput.disabled = true;
    els.chatSend.disabled = true;
    els.chatLoad.hidden = false;
  }

  init();
})();
