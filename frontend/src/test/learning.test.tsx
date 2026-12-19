import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { LearningPage } from "../pages/LearningPage";
import { LEARNING_TOPICS } from "../lib/learningContent";

function topicNav() {
  return screen.getByRole("navigation", { name: "Topics" });
}

function topicButtons() {
  return within(topicNav()).queryAllByTestId("topic-item");
}

describe("Learning Center", () => {
  it("renders all 21 topics and opens the first topic by default", () => {
    render(<LearningPage />);

    expect(LEARNING_TOPICS).toHaveLength(21);
    expect(topicButtons()).toHaveLength(21);
    expect(screen.getByTestId("learning-topic-title")).toHaveTextContent("OSI model");
    expect(screen.getByText(/Showing 21 of 21 topics/)).toBeInTheDocument();
  });

  it("filters topics with the search box and opens a matching topic", async () => {
    const user = userEvent.setup();
    render(<LearningPage />);

    const search = screen.getByLabelText("Search topics");
    await user.type(search, "central dns server");

    expect(topicButtons()).toHaveLength(1);
    expect(screen.getByTestId("learning-topic-title")).toHaveTextContent("mDNS");
    expect(screen.getByText(/Showing 1 of 21 topics/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(topicButtons()).toHaveLength(21);
  });

  it("shows an empty state for a search with no matches and can clear filters", async () => {
    const user = userEvent.setup();
    render(<LearningPage />);

    await user.type(screen.getByLabelText("Search topics"), "zzzznotatopic");
    expect(screen.getAllByText("No topics match your search").length).toBeGreaterThan(0);
    expect(topicButtons()).toHaveLength(0);

    const clearButtons = screen.getAllByRole("button", { name: "Clear search & filters" });
    await user.click(clearButtons[0]);

    expect(topicButtons()).toHaveLength(21);
    expect(screen.getByTestId("learning-topic-title")).toHaveTextContent("OSI model");
  });

  it("filters by category", async () => {
    const user = userEvent.setup();
    render(<LearningPage />);

    await user.click(screen.getByRole("button", { name: /^Troubleshooting/ }));
    expect(topicButtons()).toHaveLength(1);
    expect(screen.getByTestId("learning-topic-title")).toHaveTextContent("Network troubleshooting");

    await user.click(screen.getByRole("button", { name: /^Devices & design/ }));
    expect(topicButtons()).toHaveLength(5);
  });

  it("navigates between topics and toggles the sample interview answer", async () => {
    const user = userEvent.setup();
    render(<LearningPage />);

    expect(screen.queryByTestId("sample-answer")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show sample answer" }));
    expect(screen.getByTestId("sample-answer")).toHaveTextContent(/Physical handles cables/);

    await user.click(screen.getByRole("button", { name: "Hide sample answer" }));
    expect(screen.queryByTestId("sample-answer")).not.toBeInTheDocument();

    await user.click(within(topicNav()).getByRole("button", { name: /TCP\/IP model/ }));
    expect(screen.getByTestId("learning-topic-title")).toHaveTextContent("TCP/IP model");
    expect(screen.queryByTestId("sample-answer")).not.toBeInTheDocument();

    await user.click(within(topicNav()).getByRole("button", { name: /OSI model/ }));
    expect(screen.getByTestId("learning-topic-title")).toHaveTextContent("OSI model");
  });

  it("every topic includes a definition, hotel example, why it matters, interview question and practical example", () => {
    for (const topic of LEARNING_TOPICS) {
      expect(topic.definition.length).toBeGreaterThan(30);
      expect(topic.hotel_example.length).toBeGreaterThan(30);
      expect(topic.why_it_matters.length).toBeGreaterThan(30);
      expect(topic.interview_question.endsWith("?")).toBe(true);
      expect(topic.interview_answer.length).toBeGreaterThan(30);
      expect(topic.practical_example.length).toBeGreaterThan(30);
    }
  });
});
